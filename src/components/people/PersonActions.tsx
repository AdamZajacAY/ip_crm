import type { Option } from "@/components/ui/FormDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { contactFields, contactInitial } from "@/lib/forms";

type Person = Parameters<typeof contactInitial>[0] & { id: string; isActive: boolean };

/**
 * Akcje osoby — te same na karcie firmy i na karcie osoby: edycja, dezaktywacja, kopia danych
 * (art. 15/20 RODO) i usunięcie danych (art. 17). `companies` pozwala przenieść osobę do innej firmy.
 */
export function PersonActions({
  person,
  privacyAccess,
  canErase,
  companies,
  variant = "ghost",
}: {
  person: Person;
  privacyAccess: boolean;
  canErase: boolean;
  companies?: Option[];
  variant?: "ghost" | "secondary";
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <FormDialog
        title="Edycja osoby"
        trigger="Edytuj"
        triggerVariant={variant}
        triggerSize="sm"
        fields={contactFields({ companies })}
        initial={contactInitial(person)}
        url={`/api/contacts/${person.id}`}
        method="PATCH"
        successMessage="Zapisano"
      />
      <ActionButton
        url={`/api/contacts/${person.id}`}
        body={{ isActive: !person.isActive }}
        variant="ghost"
        confirm={person.isActive ? "Dezaktywować osobę? Historia kontaktów zostaje." : undefined}
        success={person.isActive ? "Dezaktywowano" : "Przywrócono"}
      >
        {person.isActive ? "Dezaktywuj" : "Przywróć"}
      </ActionButton>
      {privacyAccess && (
        <a
          href={`/api/contacts/${person.id}/export`}
          download
          className="btn btn-ghost btn-sm"
          title="Kopia danych osoby (art. 15 i 20 RODO) — plik JSON"
        >
          Eksport
        </a>
      )}
      {canErase && (
        <ActionButton
          url={`/api/contacts/${person.id}/anonymize`}
          method="POST"
          variant="ghost"
          confirm={`Usunąć dane osoby ${person.fullName}? Imię, kontakt i notatki zostaną trwale zastąpione znacznikami, a adres e-mail trafi na listę wykluczeń. Tej operacji nie można cofnąć.`}
          success="Dane osoby usunięte"
          title="Usunięcie danych (art. 17 RODO) — anonimizacja"
        >
          Usuń dane
        </ActionButton>
      )}
    </div>
  );
}
