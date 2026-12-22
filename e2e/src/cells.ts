// A grid's cells, each saying its place: "Cell 3.1" is row 3, column 1.
export const cells = (rowCount: number, columnCount: number) => Array.from({ length: rowCount * columnCount }, (_, i) => {
    const row = Math.floor(i / columnCount);
    const col = i % columnCount;
    return { row, col, content: [{ type: 'text' as const, value: 'Cell ' + row + '.' + col }] };
});
