import { prisma } from "@/lib/prisma";

/**
 * Ostatni kontakt tylko do przodu (reguła ELEVATE OS): odbyte spotkanie przesuwa
 * datę kontaktu z klientem, osobą i partnerem polecającym — nigdy wstecz i nigdy
 * w przyszłość. Spotkanie odhaczone dziś za ubiegły tydzień nie cofa daty.
 */
export async function touchLastContact(
  refs: { clientId?: string | null; contactId?: string | null; partnerId?: string | null },
  when: Date,
) {
  const at = when.getTime() > Date.now() ? new Date() : when;
  const forward = { OR: [{ lastContactAt: null }, { lastContactAt: { lt: at } }] };

  await Promise.all([
    refs.clientId
      ? prisma.client.updateMany({ where: { id: refs.clientId, ...forward }, data: { lastContactAt: at } })
      : null,
    refs.contactId
      ? prisma.contact.updateMany({ where: { id: refs.contactId, ...forward }, data: { lastContactAt: at } })
      : null,
    refs.partnerId
      ? prisma.referralPartner.updateMany({ where: { id: refs.partnerId, ...forward }, data: { lastContactAt: at } })
      : null,
  ]);
}

/** Lead z listy docelowej po pierwszym kontakcie przechodzi do „pierwszy kontakt”, po spotkaniu — do „w rozmowach”. Klientem zostaje dopiero po konwersji. */
export async function promoteClientStatus(clientId: string, to: "KONTAKT" | "ROZMOWY") {
  const from = to === "ROZMOWY" ? ["CEL", "KONTAKT"] : ["CEL"];
  await prisma.client.updateMany({ where: { id: clientId, status: { in: from } }, data: { status: to } });
}
