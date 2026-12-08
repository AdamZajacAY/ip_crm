import { OrganizationList, type OrgSearch } from "@/components/clients/OrganizationList";

export const dynamic = "force-dynamic";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<OrgSearch> }) {
  return <OrganizationList area="clients" sp={await searchParams} />;
}
