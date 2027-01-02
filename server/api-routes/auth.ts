import { Router, type Request, type Response } from "express";
import { storage } from "../storage";
import bcrypt from "bcryptjs";
import { requireAuth, type AuthRequest } from "../middleware/auth";
import { logger } from "../utils/logger";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { hashResetToken, issuePasswordReset } from "../services/password-reset";
import { sendRegistrationSuccessEmail } from "../utils/email";
import { getIO, disconnectUserSockets, disconnectSessionSockets } from "../socket";
import {
  DEMO_READ_ONLY_CODE,
  DEMO_READ_ONLY_MESSAGE,
  DEMO_SHOWCASE_ACCOUNTS,
  findDemoShowcaseAccount,
  getSessionCookieName,
  isDemoInstanceEnabled,
  isDemoShowcaseEmail,
} from "../utils/demo-mode";
import { isRequestInDemoContext } from "../middleware/demo-guard";
import { getEffectiveDeploymentConfig } from "../utils/deployment-config";
import { asyncRoute } from "../utils/async-route";
import { normalizeEmail } from "../utils/normalize-email";
import { getAllowedRegistrationDomains, isEmailDomainAllowed, isRegistrationApprovalRequired, isSelfRegistrationEnabled } from "../utils/registration";
import { passwordSchema } from "../utils/password-policy";

const router: Router = Router();

function regenerateSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

// ==================== AUTH SCHEMAS ====================

const registerSchema = z.object({
  name: z.string().min(2, "İsim en az 2 karakter olmalıdır.").max(50),
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
  password: passwordSchema,
});

const loginSchema = z.object({
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
  password: z.string().min(1, "Şifre gereklidir."),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Mevcut şifre gereklidir."),
  newPassword: passwordSchema,
});

const forgotPasswordSchema = z.object({
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, "Token gereklidir."),
  password: passwordSchema,
});

const demoLoginSchema = z.object({
  roleKey: z.enum(["demo-admin", "demo-ogretmen", "demo-ogrenci", "demo-veli"]),
});

// Hesap bulunamadığında karşılaştırılan, hiçbir hesaba ait olmayan özet (kayıt ve kullanıcı rotalarındaki maliyetle: 10).
const PLACEHOLDER_PASSWORD_HASH = "$2b$10$NN8.E2RBvR7f5BDzMgyUQOy.FV1MIJdEK.0y8sg8avcVLuCYEaL/e";

// ==================== AUTH ROUTES ====================

router.get("/demo-info", (_req: Request, res: Response) => {
  const deploymentConfig = getEffectiveDeploymentConfig();
  res.json({
    enabled: isDemoInstanceEnabled(),
    basePath: deploymentConfig.basePath,
    readOnlyMessage: DEMO_READ_ONLY_MESSAGE,
    accounts: DEMO_SHOWCASE_ACCOUNTS,
  });
});

router.get("/registration-info", (_req: Request, res: Response) => {
  res.json({ enabled: isSelfRegistrationEnabled(), ...(isRegistrationApprovalRequired() ? { approvalRequired: true } : {}) });
});

router.post("/demo-login", async (req: Request, res: Response) => {
  if (!isDemoInstanceEnabled()) {
    return res.status(404).json({ message: "Demo girişi bu kurulumda etkin değil." });
  }
  try {
    const validation = demoLoginSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: "Geçersiz demo rol seçimi." });
    }

    const account = findDemoShowcaseAccount(validation.data.roleKey);
    if (!account) {
      return res.status(404).json({ message: "Demo rolü bulunamadı." });
    }

    const user = await storage.getUserByEmail(account.email);
    if (!user || (user as any).isActive === false) {
      return res.status(404).json({
        message: "Demo hesabı veritabanında henüz hazırlanmamış. Lütfen db:prepare-demo komutunu çalıştırın.",
      });
    }

    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.sessionVersion = user.sessionVersion ?? 0;
    req.session.isDemoSession = true;
    const { password: _, ...userWithoutPassword } = user;
    res.json({
      user: {
        ...userWithoutPassword,
        isDemoUser: true,
      },
    });
  } catch (error) {
    logger.error({ err: error }, "[Auth] Demo login error");
    res.status(500).json({ message: "Demo girişi başarısız oldu." });
  }
});

router.post("/register", async (req: Request, res: Response) => {
  if (!isSelfRegistrationEnabled()) {
    return res.status(403).json({ message: "Kayıt kapalı. Hesabınızı okul yönetimi oluşturur." });
  }
  try {
    const validation = registerSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: validation.error.issues[0].message });
    }

    const { name, password, email } = validation.data;
    const allowedDomains = getAllowedRegistrationDomains();
    if (!isEmailDomainAllowed(email, allowedDomains)) {
      return res.status(403).json({
        message: `Kayıt yalnızca şu e-posta uzantılarıyla yapılabilir: ${allowedDomains.map((domain) => `@${domain}`).join(", ")}`,
      });
    }
    const existingUser = await storage.getUserByEmail(normalizeEmail(email));
    if (existingUser) return res.status(400).json({ message: "Bu e-posta adresi zaten kayıtlı." });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const approvalRequired = isRegistrationApprovalRequired();
    if (!approvalRequired) await regenerateSession(req);
    // Onaylı modda hesap pasif doğar (isActive=false, deactivatedAt boş = bekleyen kayıt); oturum, günlük ve e-posta yönetici onayına kalır.
    const user = await storage.createUser({
      name,
      email: normalizeEmail(email),
      password: hashedPassword,
      role: 'student',
      ...(approvalRequired ? { isActive: false } : {}),
    });

    if (!approvalRequired) {
      req.session.userId = user.id;
      req.session.sessionVersion = user.sessionVersion ?? 0;
      await storage.createLog(user.id, "REGISTER", `User registered as student`);
      try {
        await sendRegistrationSuccessEmail(user.email, user.name);
      } catch (emailError) {
        logger.warn({ err: emailError, userId: user.id }, "[Auth] Kayıt bilgilendirme e-postası kuyruğa alınamadı.");
      }
    }
    try {
      const admins = (await storage.getAllUsers()).filter((candidate) => candidate.role === "admin");
      const notifications = await Promise.all(admins.map((admin) => storage.createNotification({
        userId: admin.id,
        title: approvalRequired ? "Onay Bekleyen Kayıt" : "Yeni Üye Kaydı",
        message: approvalRequired
          ? `${user.name} (${user.email}) kayıt oldu; hesabı onayınızı bekliyor.`
          : `${user.name} (${user.email}) öğrenci hesabı ile kayıt oldu.`,
        type: "registration",
      })));
      try {
        const io = getIO();
        admins.forEach((admin, index) => io.to(`user_${admin.id}`).emit("notification", notifications[index]));
      } catch (socketError) {
        logger.warn({ err: socketError }, "[Auth] Kayıt bildirimi saklandı; anlık bağlantı kullanılamadı.");
      }
    } catch (notificationError) {
      logger.error({ err: notificationError }, "[Auth] Yeni kayıt admin bildirimi oluşturulamadı.");
    }
    if (approvalRequired) {
      return res.status(202).json({
        pending: true,
        message: "Kaydınız alındı. Hesabınız yönetici onayından sonra kullanılabilir.",
      });
    }
    const { password: _, ...userWithoutPassword } = user;
    res.json({ user: userWithoutPassword });
  } catch (error) {
    logger.error({ err: error }, "Registration error");
    res.status(500).json({ message: "Kayıt işlemi başarısız oldu." });
  }
});

router.post("/login", async (req: Request, res: Response) => {
  try {
    const validation = loginSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: fromZodError(validation.error).message });
    }

    const { email, password } = validation.data;
    if (!isDemoInstanceEnabled() && isDemoShowcaseEmail(email)) {
      return res.status(403).json({ message: "Demo hesapları bu kurulumda kullanılamaz." });
    }
    const demoContext = isRequestInDemoContext(req);
    if (demoContext && !isDemoShowcaseEmail(email)) {
      return res.status(403).json({
        code: DEMO_READ_ONLY_CODE,
        message: "Demo modunda yalnızca hazır demo hesaplarıyla (demo-admin, demo-ogretmen, demo-ogrenci, demo-veli) giriş yapılabilir.",
      });
    }

    const user = await storage.getUserByEmail(normalizeEmail(email));
    // Parola her durumda doğrulanır; yanıt süresi hesabın varlığını ele vermesin.
    const isPasswordMatch = await bcrypt.compare(password, user?.password ?? PLACEHOLDER_PASSWORD_HASH);
    if (!user || (user as any).isActive === false || !isPasswordMatch) {
      return res.status(401).json({ message: "Geçersiz e-posta veya şifre." });
    }
    
    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.sessionVersion = user.sessionVersion ?? 0;
    const isDemoUser = demoContext || isDemoInstanceEnabled() || isDemoShowcaseEmail(user.email);
    if (isDemoUser) {
      req.session.isDemoSession = true;
    } else {
      await storage.createLog(user.id, "LOGIN", `User logged in`);
    }
    const { password: _, ...userWithoutPassword } = user;
    res.json({ user: { ...userWithoutPassword, isDemoUser } });
  } catch (error) {
    logger.error({ err: error }, "Login error");
    res.status(500).json({ message: "Giriş işlemi başarısız oldu." });
  }
});

router.post("/logout", requireAuth, asyncRoute(async (req: AuthRequest, res: Response) => {
  const isDemoUser = isDemoInstanceEnabled() || isDemoShowcaseEmail(req.user!.email);
  if (!isDemoUser) {
    await storage.createLog(req.user!.id, "LOGOUT", `User logged out`);
  }
  const cookieOptions = { secure: Boolean(req.session.cookie.secure), sameSite: req.session.cookie.sameSite };
  disconnectSessionSockets(req.sessionID);
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ message: "Oturum kapatılamadı." });
    }

    res.clearCookie(getSessionCookieName(), {
      path: "/",
      httpOnly: true,
      secure: cookieOptions.secure,
      sameSite: cookieOptions.sameSite,
    });
    res.json({ message: "Oturum kapatıldı." });
  });
}));

router.get("/me", requireAuth, asyncRoute(async (req: AuthRequest, res: Response) => {
  // requireAuth ilişkisiz kullanıcı yükler; istemci class/assignedCategories/classes bekler.
  const fullUser = (await storage.getUser(req.user!.id)) ?? req.user!;
  const { password, ...userWithoutPassword } = fullUser;
  const isDemoUser = Boolean(
    req.session?.isDemoSession ||
      isDemoInstanceEnabled() ||
      isDemoShowcaseEmail(userWithoutPassword.email),
  );
  res.json({ user: { ...userWithoutPassword, isDemoUser } });
}));

router.patch("/me", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.role === "student") {
      return res.status(403).json({ message: "Öğrenci profil bilgileri yalnızca okul yönetimi tarafından güncellenebilir." });
    }
    const profileSchema = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      email: z.string().trim().email().optional(),
      phoneNumber: z.string().trim().max(30).optional(),
      address: z.string().trim().max(500).optional(),
    }).strict();
    const validation = profileSchema.safeParse(req.body);
    if (!validation.success) return res.status(400).json({ message: fromZodError(validation.error).message });
    const { name, email, phoneNumber, address } = validation.data;
    const updateData: any = {};

    if (name !== undefined) updateData.name = name;
    if (phoneNumber !== undefined) updateData.phoneNumber = phoneNumber || null;
    if (address !== undefined) updateData.address = address || null;

    if (email) {
      const trimmedEmail = normalizeEmail(email);
      // E-posta değiştiriliyorsa başka bir kullanıcıda olup olmadığını kontrol et
      if (trimmedEmail !== req.user!.email) {
        const existingUser = await storage.getUserByEmail(trimmedEmail);
        if (existingUser && existingUser.id !== req.user!.id) {
          return res.status(400).json({ message: "Bu e-posta adresi başka bir hesap tarafından kullanılıyor." });
        }
      }
      updateData.email = trimmedEmail;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: "Güncellenecek veri bulunamadı." });
    }

    const updatedUser = await storage.updateUser(req.user!.id, updateData);
    const { password, ...userWithoutPassword } = updatedUser;
    res.json({ user: userWithoutPassword });
  } catch (error) {
    logger.error({ err: error }, "Profile update error");
    res.status(500).json({ message: "Profil güncellenemedi." });
  }
});

router.post("/change-password", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const validation = changePasswordSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: fromZodError(validation.error).message });
    }

    const { currentPassword, newPassword } = validation.data;
    
    // Fetch the full user to get their current hashed password
    const user = await storage.getUser(req.user!.id);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı." });
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Mevcut şifreniz yanlış." });
    }

    // Hash the new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    
    // Update the password
    const updated = await storage.updateUser(user.id, { password: hashedNewPassword });
    disconnectUserSockets(user.id);
    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.sessionVersion = updated.sessionVersion ?? 0;
    await storage.createLog(user.id, "PASSWORD_CHANGE", "User changed their password");
    
    res.json({ message: "Şifreniz başarıyla güncellendi." });
  } catch (error) {
    res.status(500).json({ message: "Şifre güncellenirken bir hata oluştu." });
  }
});

router.post("/forgot-password", async (req: Request, res: Response) => {
  try {
    const validation = forgotPasswordSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: fromZodError(validation.error).message });
    }

    const { email } = validation.data;
    const user = await storage.getUserByEmail(normalizeEmail(email));

    if (!user) {
      // For security, don't reveal that the user doesn't exist
      return res.json({ message: "E-posta başarıyla gönderildi." });
    }

    try {
      await issuePasswordReset(user, { requestedBy: "self", requestIp: req.ip });
    } catch (emailErr) {
      logger.warn({ err: emailErr, userId: user.id }, "[Auth] Şifre sıfırlama e-postası Gmail kuyruğuna alınamadı.");
    }

    await storage.createLog(user.id, "FORGOT_PASSWORD", "Password reset requested");

    res.json({ message: "E-posta başarıyla gönderildi." });
  } catch (error) {
    logger.error({ err: error }, "[Auth] forgot-password işlemi sırasında beklenmedik hata.");
    res.status(500).json({ message: "İşlem sırasında bir hata oluştu." });
  }
});

router.post("/reset-password", async (req: Request, res: Response) => {
  try {
    const validation = resetPasswordSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ message: fromZodError(validation.error).message });
    }

    const { token, password } = validation.data;
    const tokenHash = hashResetToken(token);
    const resetRequest = await storage.getPasswordResetRequestByToken(tokenHash);
    const user = resetRequest?.user || await storage.getUserByResetToken(tokenHash);
    const expiry = resetRequest?.expiresAt || user?.resetTokenExpiry;

    if (!user || !expiry || expiry < new Date() || (resetRequest && resetRequest.status !== "pending")) {
      if (resetRequest?.status === "pending" && expiry && expiry < new Date()) {
        await storage.updatePasswordResetRequest(resetRequest.id, { status: "expired" });
      }
      return res.status(400).json({ message: "Geçersiz veya süresi dolmuş token." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await storage.updateUser(user.id, {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpiry: null,
    });
    disconnectUserSockets(user.id);
    if (resetRequest) await storage.updatePasswordResetRequest(resetRequest.id, { status: "completed", completedAt: new Date() });

    await storage.createLog(user.id, "RESET_PASSWORD", "Password reset successfully");

    res.json({ message: "Şifreniz başarıyla sıfırlandı." });
  } catch (error) {
    logger.error({ err: error }, "Reset password error");
    res.status(500).json({ message: "İşlem sırasında bir hata oluştu." });
  }
});

export default router;
