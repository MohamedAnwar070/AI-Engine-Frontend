import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";

// Loaded separately, so a visitor's phone never downloads the admin app.
const AdminApp = lazy(() => import("./AdminApp"));
const PublicChat = lazy(() => import("./pages/PublicChat"));

const Loading = () => (
  <p role="status" className="p-6 text-sm text-muted-foreground">
    Loading...
  </p>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <BrowserRouter>
        <Suspense fallback={<Loading />}>
          <Routes>
            {/* Outside AuthProvider: visitors never load, send or clear an admin session. */}
            <Route path="/c/:slug" element={<PublicChat />} />
            <Route path="*" element={<AdminApp />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
