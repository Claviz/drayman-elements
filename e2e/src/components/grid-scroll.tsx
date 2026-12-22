const rowCount = 400;
const columnCount = 40;

// Like a pivot grid: the component sends only the rows around the scrolled position, each with a row name that stays
// on the left over the values.
export const component: DraymanComponent = async ({ forceUpdate }) => {
    let top = 0;
    return () => {
        const grid = [];
        for (let row = Math.max(0, top - 10); row < Math.min(rowCount, top + 30); row++) {
            grid.push({
                row, col: 0, content: [{ type: 'text', value: 'Row name ' + row }],
                cellStyle: { position: 'sticky', left: 0, zIndex: 100, background: '#fff' },
            });
            for (let col = 1; col < columnCount; col++) {
                grid.push({ row, col, content: [{ type: 'text', value: 'Value ' + row + '.' + col }], cellStyle: { background: '#fff' } });
            }
        }
        return <div style={{ width: '600px', height: '400px' }}>
            <drayman-grid
                style={{ height: '100%', overflow: 'auto', background: '#fff' }}
                cellHeight={30}
                cellWidth={120}
                rowCount={rowCount}
                columnCount={columnCount}
                grid={grid}
                onScroll={async ({ currentRow }) => { top = currentRow; await forceUpdate(); }}
            />
        </div>;
    };
};
