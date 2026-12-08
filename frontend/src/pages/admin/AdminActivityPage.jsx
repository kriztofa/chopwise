import { DataTable, PageHead, fmtDate, useAdminList } from './shared';

export default function AdminActivityPage() {
  const { q, params, set } = useAdminList('/audit', { limit: 50 });
  return (
    <div>
      <PageHead title="Activity log" description="Every admin action, who took it and when. Entries can’t be edited or deleted from the app." />
      <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No admin activity yet"
        columns={['When', 'Who', 'Action', 'Details']}
        row={(a) => (
          <tr key={a.id}>
            <td className="whitespace-nowrap px-4 py-3 text-ink-500">{fmtDate(a.createdAt)}</td>
            <td className="px-4 py-3">{a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : 'Deleted user'}</td>
            <td className="px-4 py-3 font-mono text-xs">{a.action}</td>
            <td className="px-4 py-3">{a.summary}</td>
          </tr>
        )} />
    </div>
  );
}
