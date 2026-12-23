import { rows } from '../orders';

const data = rows(2).map((row, index) => ({ ...row, note: { type: 'text-field' as const, value: 'Note', disabled: index === 1 } }));

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '300px' }}>
        <drayman-table disableToolbar columns={[{ field: 'name', label: 'Name' }, { field: 'note', label: 'Note' }]} data={data}
            onCellValueChange={async () => { }} />
    </div>;
};
