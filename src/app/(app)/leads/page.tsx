import { OrganizationList, type OrgSearch } from "@/components/clients/OrganizationList";

export const dynamic = "force-dynamic";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<OrgSearch> }) {
  return <OrganizationList area="leads" sp={await searchParams} />;
}
