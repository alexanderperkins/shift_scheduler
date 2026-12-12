type DashboardPageProps = {
  searchParams: Promise<{ show?: string | string[] }>;
};

export default async function DashboardPage(_props: DashboardPageProps): Promise<never> {
  throw new Error("not implemented");
}
