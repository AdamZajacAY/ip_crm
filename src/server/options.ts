import { prisma } from "@/lib/prisma";
import { STAGE_LABEL, type Stage } from "@/lib/domain";
import type { FormOptions } from "@/lib/forms";

/** Opcje list wyboru dla formularzy — aktywne rekordy, posortowane po nazwie. */
export async function formOptions(): Promise<FormOptions> {
  const [users, clients, contacts, partners, events, opportunities] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
    prisma.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, segment: true, status: true } }),
    prisma.contact.findMany({
      where: { isActive: true },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, position: true, clientId: true },
    }),
    prisma.referralPartner.findMany({
      where: { isActive: true },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, company: true },
    }),
    prisma.event.findMany({ orderBy: { startDate: "desc" }, take: 30, select: { id: true, name: true } }),
    prisma.opportunity.findMany({
      where: { stage: { notIn: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] } },
      orderBy: { title: "asc" },
      select: { id: true, title: true, stage: true, clientId: true },
    }),
  ]);

  return {
    users: users.map((u) => ({ value: u.id, label: u.fullName })),
    clients: clients.map((c) => ({ value: c.id, label: `${c.name} · ${c.segment}${c.status === "KLIENT" ? " · klient" : ""}` })),
    companyNames: clients.map((c) => c.name),
    contacts: contacts.map((c) => ({
      value: c.id,
      label: c.position ? `${c.fullName} — ${c.position}` : c.fullName,
      parent: c.clientId,
    })),
    partners: partners.map((p) => ({ value: p.id, label: p.company ? `${p.fullName} (${p.company})` : p.fullName })),
    events: events.map((e) => ({ value: e.id, label: e.name })),
    opportunities: opportunities.map((o) => ({
      value: o.id,
      label: `${o.title} · ${STAGE_LABEL[o.stage as Stage] ?? o.stage}`,
      parent: o.clientId,
    })),
  };
}
