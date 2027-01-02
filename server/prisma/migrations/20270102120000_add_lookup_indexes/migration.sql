-- CreateIndex
CREATE INDEX "ClassTeacherCourse_teacherId_idx" ON "ClassTeacherCourse"("teacherId");

-- CreateIndex
CREATE INDEX "Quiz_createdBy_createdAt_idx" ON "Quiz"("createdBy", "createdAt");

-- CreateIndex
CREATE INDEX "Quiz_categoryId_idx" ON "Quiz"("categoryId");

-- CreateIndex
CREATE INDEX "Question_quizId_order_idx" ON "Question"("quizId", "order");
