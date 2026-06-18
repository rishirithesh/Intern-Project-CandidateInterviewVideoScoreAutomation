import BrandingHeader from "@/components/ui/branding-header";
import BrandingFooter from "@/components/ui/branding-footer";
import type { ReactNode } from "react";

interface BrandingShellProps {
  children: ReactNode;
  headerAction?: ReactNode;
  headerLabel?: string;
}

export default function BrandingShell({
  children,
  headerAction,
  headerLabel,
}: BrandingShellProps) {
  return (
    <>
      <BrandingHeader action={headerAction} label={headerLabel} />
      <main className="min-h-screen bg-[#070b14] text-white">
        <div className="mx-auto max-w-6xl px-6 py-8 md:py-12">{children}</div>
      </main>
      <BrandingFooter />
    </>
  );
}
