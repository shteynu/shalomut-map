import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArchitecturePage } from "@/components/architecture";
import { architecture, architectureLayout } from "@/lib/architecture";
import { readArchitectureLink } from "@/lib/architecture/deep-link";
import { resolveManagerSessionFromHeaders } from "@/lib/server/session-auth";
import "./architecture.css";

export const metadata: Metadata = { title: "Architecture · Shalomut Map" };

/**
 * How the system works, drawn from one data file.
 *
 * It reads no persistence and names no school, so there is no visit to record.
 * It is an administrator's screen because it lists the system's parts and
 * files, which a school's own user has no use for.
 */
export default async function AdminArchitecturePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();

  // The same second lock the other administrator screens have: the middleware
  // refused everybody else already.
  const session = await resolveManagerSessionFromHeaders({
    headers: await headers(),
  });
  if (!session?.isPlatformAdministrator) notFound();

  return (
    <ArchitecturePage
      data={architecture}
      layout={architectureLayout}
      link={readArchitectureLink(await searchParams, architecture)}
    />
  );
}
