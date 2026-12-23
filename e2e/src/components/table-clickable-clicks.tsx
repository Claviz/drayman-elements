import { rows } from '../orders';

const data = rows(6).map(row => ({ ...row, act: { type: 'button' as const, value: 'Open' } }));
const columns = [{ field: 'name', label: 'Name' }, { field: 'act', label: '' }];
const clickableRows = [true, false, true, false, false, true];

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const said = { single: [] as string[], double: [] as string[] };
    const say = (table: keyof typeof said, what: string) => async ({ rowIndex }: { rowIndex: number }) => {
        said[table].push(`${what} ${rowIndex}`);
        await forceUpdate();
    };
    return () => <div>
        <div class="single" style={{ height: '350px' }}>
            <div class="said">{said.single.join(', ')}</div>
            <drayman-table disableToolbar columns={columns} data={data} clickableRows={clickableRows}
                onCellClick={say('single', 'click')} onCellButtonClick={say('single', 'button')} />
        </div>
        <div class="double" style={{ height: '350px' }}>
            <div class="said">{said.double.join(', ')}</div>
            <drayman-table disableToolbar columns={columns} data={data} clickableRows={clickableRows}
                onCellClick={say('double', 'click')} onCellDblClick={say('double', 'double-click')} />
        </div>
    </div>;
};
