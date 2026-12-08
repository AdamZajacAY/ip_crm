import { OrganizationView } from "@/components/clients/OrganizationView";

export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrganizationView id={id} area="leads" />;
}
