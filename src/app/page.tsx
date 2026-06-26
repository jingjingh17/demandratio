import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { LoginScreen } from "@/components/auth/login-screen";
import { loginAction, logoutAction, runPipelineAction, saveIngestConfigAction, setSchedulerEnabledAction } from "@/app/actions";
import { isAuthenticated, isPasswordConfigured } from "@/lib/auth";
import { getDashboardDataSafe } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export default async function Home() {
  const passwordConfigured = isPasswordConfigured();
  const authenticated = await isAuthenticated();
  if (!passwordConfigured || !authenticated) {
    return <LoginScreen loginAction={loginAction} passwordConfigured={passwordConfigured} />;
  }

  const data = await getDashboardDataSafe();
  return (
    <DashboardShell
      initialData={data}
      logoutAction={logoutAction}
      runPipelineAction={runPipelineAction}
      saveIngestConfigAction={saveIngestConfigAction}
      setSchedulerEnabledAction={setSchedulerEnabledAction}
    />
  );
}
