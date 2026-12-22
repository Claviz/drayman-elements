import { cells } from '../cells';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let columnCount = 3;
    const grid = cells(20, 6);
    return () => <div style={{ width: '800px', height: '300px' }}>
        <drayman-button label="Six columns" onClick={async () => { columnCount = 6; await forceUpdate(); }} />
        <drayman-grid style={{ height: '100%', overflow: 'auto' }} cellHeight={30} cellWidth={120} rowCount={20} columnCount={columnCount} grid={grid} />
    </div>;
};
