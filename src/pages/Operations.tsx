import { useEffect, useRef, useState } from "react";

import { PageContainer } from "@/components/layout/PageContainer";
import { GovernancePanel } from "@/components/operations/LogPanels";
import { OverviewPanel } from "@/components/operations/OverviewPanel";
import { ProjectPanel } from "@/components/operations/ProjectPanel";
import { TemplatesPanel } from "@/components/operations/TemplatesPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Operations() {
  const [tab, setTab] = useState("failures");
  const [projectId, setProjectId] = useState("");
  const [inspectCount, setInspectCount] = useState(0);
  const projectTabRef = useRef<HTMLButtonElement>(null);

  const handleInspect = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    setTab("project");
    setInspectCount((count) => count + 1);
  };

  // The Inspect button disappears with its tab, so put focus on the tab it opened.
  useEffect(() => {
    if (inspectCount > 0) projectTabRef.current?.focus();
  }, [inspectCount]);

  return (
    <PageContainer title="Operations" description="Find failing tools and weak projects, then look into one project at a time.">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Operations">
          <TabsTrigger value="failures">Failures</TabsTrigger>
          <TabsTrigger value="project" ref={projectTabRef}>
            One project
          </TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="governance">Governance log</TabsTrigger>
        </TabsList>
        <TabsContent value="failures">
          <OverviewPanel onInspect={handleInspect} />
        </TabsContent>
        {/* These two hold running tests and unsaved form text, so a tab change must not unmount them. */}
        <TabsContent value="project" forceMount className="data-[state=inactive]:hidden">
          <ProjectPanel projectId={projectId} onProjectChange={setProjectId} />
        </TabsContent>
        <TabsContent value="templates" forceMount className="data-[state=inactive]:hidden">
          <TemplatesPanel />
        </TabsContent>
        <TabsContent value="governance">
          <GovernancePanel />
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
