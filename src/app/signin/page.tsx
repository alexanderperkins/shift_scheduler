type SignInPageProps = { searchParams: Promise<{ callbackUrl?: string | string[] }> };

export default async function SignInPage({ searchParams }: SignInPageProps): Promise<React.JSX.Element> {
  void searchParams;
  throw new Error("not implemented");
}
