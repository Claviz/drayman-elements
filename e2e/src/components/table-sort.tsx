import { columns } from '../orders';

export const component: DraymanComponent = async () => {
    const data = [
        { name: { type: 'text' as const, value: 'Item 10' }, amount: { type: 'text' as const, value: '1000' } },
        { name: { type: 'text' as const, value: 'Item 2' }, amount: { type: 'text' as const, value: '20' } },
        { name: { type: 'text' as const, value: 'No amount' } },
        { name: { type: 'text' as const, value: 'Item 1' }, amount: { type: 'text' as const, value: '-5.5' } },
    ];
    return () => <div style={{ height: '400px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar sort columns={columns} data={data} />
    </div>;
};
