import { PlannerComponent } from '@gitroom/frontend/components/planner/planner.component';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'Postiz' : 'Gitroom'} Planner`,
  description: '',
};

export default async function Page() {
  return <PlannerComponent />;
}
