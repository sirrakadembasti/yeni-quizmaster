import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { userApi } from "@/lib/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateAdminRelations } from "@/lib/admin-cache";

const PENDING_KEY = ["users", "pending-registrations"];

// REGISTRATION_MODE=approval iken kendi kendine kayıt olan, yönetici onayını bekleyen öğrenciler.
// Bekleyen yoksa (ya da liste alınamazsa) hiçbir şey çizilmez.
export function PendingRegistrationsCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const pendingQuery = useQuery({ queryKey: PENDING_KEY, queryFn: () => userApi.getPendingRegistrations() });

  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      approve ? userApi.approvePendingRegistration(id) : userApi.rejectPendingRegistration(id),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_KEY });
      await invalidateAdminRelations(queryClient);
      toast({ title: "Başarılı", description: result.message });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Hata", description: error.message || "İşlem başarısız." });
    },
  });

  const pending = pendingQuery.data?.users ?? [];
  if (pending.length === 0) return null;

  return (
    <section aria-labelledby="pending-registrations-title" className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3 print:hidden no-print dark:bg-amber-950/20 dark:border-amber-800">
      <h2 id="pending-registrations-title" className="font-semibold">Onay Bekleyen Kayıtlar ({pending.length})</h2>
      <ul className="divide-y">
        {pending.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p className="font-medium">{person.name}</p>
              <p className="text-sm text-muted-foreground">{person.email}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: person.id, approve: true })}>
                Onayla
              </Button>
              <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: person.id, approve: false })}>
                Reddet
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
