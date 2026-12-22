import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const all = rows(40);
    // The server's own size, which it goes back to as a search does.
    let pageSize = 25;
    const asked = [];
    return () => <div>
        <div class="asked">Asked: {asked.join(', ') || 'none'}</div>
        <drayman-button label="Back to 25" onClick={async () => { pageSize = 25; await forceUpdate(); }} />
        <div style={{ height: '700px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize disableInternalProcessing
                columns={columns} data={all.slice(0, pageSize)} itemCount={all.length} pageIndex={0} pageSize={pageSize}
                onPageChange={async (change) => { asked.push(change.pageSize); pageSize = change.pageSize; await forceUpdate(); }} />
        </div>
    </div>;
};
