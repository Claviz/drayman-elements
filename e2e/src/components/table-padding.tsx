export const component: DraymanComponent = async () => {
    return () => <div style={{ width: '400px', height: '300px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar cellPadding={12} edgePadding={24} pinnedBackground="rgb(250, 240, 230)"
            columns={[
                { field: 'name', label: 'Name', pinned: 'left', style: { minWidth: '150px' } },
                { field: 'a', label: 'A', style: { minWidth: '200px' } },
                { field: 'b', label: 'B', style: { minWidth: '200px' } },
            ]}
            data={[{ name: { type: 'text', value: 'Row 0' }, a: { type: 'text', value: 'a' }, b: { type: 'text', value: 'b' } }]} />
    </div>;
};
