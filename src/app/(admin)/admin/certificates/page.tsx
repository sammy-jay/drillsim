import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { ActionForm } from "@/components/admin/ActionForm";
import { AdminTitle, Empty, Pager, SearchBox, cellLink, fmtDate, pageParam, param } from "@/components/admin/ui";
import { adminRestoreCertificate, adminRevokeCertificate } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin/auth";
import { listCertificatesAdmin } from "@/lib/admin/data";

export const instant = false;

export const metadata: Metadata = { title: "Certificates" };

async function Certificates({ searchParams }: { searchParams: PageProps<"/admin/certificates">["searchParams"] }) {
  await requireAdmin("/admin/certificates");
  const sp = await searchParams;
  const q = param(sp.q);
  const list = await listCertificatesAdmin({ q, page: pageParam(sp.page) });
  return (
    <>
      <AdminTitle title="Certificates" description="Every learning-path certificate issued. Withdrawing one makes its public verification page say so; restoring undoes that." />
      <div className="mb-4">
        <SearchBox action="/admin/certificates" q={q} placeholder="Search code, name or path" />
      </div>
      {list.rows.length ? (
        <DataTable
          columns={[
            { key: "code", label: "Code" },
            { key: "name", label: "Name on certificate" },
            { key: "path", label: "Path" },
            { key: "issued", label: "Issued" },
            { key: "state", label: "Status", className: "whitespace-normal" },
          ]}
          rows={list.rows.map((c) => ({
            code: (
              <Link href={`/verify/${c.code}`} className="font-mono text-[12px] text-ink-2 hover:text-ink hover:underline">
                {c.code}
              </Link>
            ),
            name: (
              <Link href={`/admin/users/${c.userId}`} className={cellLink}>
                {c.name}
                {c.email && <span className="block text-[11.5px] font-normal text-ink-3">{c.email}</span>}
              </Link>
            ),
            path: c.pathTitle,
            issued: fmtDate(c.issuedAt),
            state: c.revokedAt ? (
              <span className="flex flex-wrap items-center gap-2">
                <Badge status="critical">Withdrawn {fmtDate(c.revokedAt)}</Badge>
                <span className="text-[12px] text-ink-3">{c.revokedReason}</span>
                <ActionForm action={adminRestoreCertificate} fields={{ code: c.code }} submit="Restore" variant="quiet" inline />
              </span>
            ) : (
              <ActionForm action={adminRevokeCertificate} fields={{ code: c.code }} submit="Withdraw" variant="danger" inline confirm={`Withdraw certificate ${c.code}? Its verification page will say it was withdrawn.`}>
                <input name="reason" required minLength={3} placeholder="Reason" aria-label="Reason" className="h-8 w-40 rounded-md border border-line bg-panel-2 px-2 text-[12.5px] text-ink outline-none focus:border-accent" />
              </ActionForm>
            ),
          }))}
        />
      ) : (
        <Empty>No certificates match.</Empty>
      )}
      <Pager base="/admin/certificates" page={list.page} pages={list.pages} total={list.total} keep={{ q }} />
    </>
  );
}

export default function CertificatesPage({ searchParams }: PageProps<"/admin/certificates">) {
  return (
    <Suspense fallback={<AdminLoading rows={10} />}>
      <Certificates searchParams={searchParams} />
    </Suspense>
  );
}
