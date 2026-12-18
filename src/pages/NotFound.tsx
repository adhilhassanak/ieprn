import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <Layout>
      <div className="container py-20 flex items-center justify-center">
        <div className="rounded-3xl border border-border bg-white p-10 text-center shadow-elevated max-w-md w-full">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary font-bold text-lg mb-4">
            404
          </div>
          <h1 className="text-2xl font-bold text-foreground">Page not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The page <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">{location.pathname}</code> could not be found.
          </p>
          <Button asChild className="mt-6 bg-gradient-emerald text-primary-foreground shadow-sm">
            <Link to="/">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Return to Home
            </Link>
          </Button>
        </div>
      </div>
    </Layout>
  );
};

export default NotFound;
