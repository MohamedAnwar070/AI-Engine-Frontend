import { Link, useLocation } from "react-router-dom";

import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const { pathname } = useLocation();
  return (
    <PageContainer
      title="Page not found"
      description={
        <>
          There is nothing at <code className="break-all font-mono">{pathname}</code>. The link may be old, or the project was
          deleted.
        </>
      }
    >
      <Button asChild>
        <Link to="/projects">Go to projects</Link>
      </Button>
    </PageContainer>
  );
}
