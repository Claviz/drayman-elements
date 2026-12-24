const nodes = [
    { id: 'orders', label: 'Orders' },
    { id: 'customers', label: 'Customers' },
    { id: 'clean', label: 'Clean the data' },
    { id: 'report', label: 'Sales report' },
];
const links = [
    { id: 'a', source: 'orders', target: 'clean', label: 'daily' },
    { id: 'b', source: 'customers', target: 'clean' },
    { id: 'c', source: 'clean', target: 'report', label: 'when it is done' },
];
const many = Array.from({ length: 14 }, (_, i) => ({ id: i, label: `Step ${i + 1}` }));
const manyLinks = many.slice(1).map((node, i) => ({ source: Math.floor(i / 2) * 2, target: node.id }));

export const graph = {
    data: {
        plain: { nodes, links },
        'other labels': { nodes: nodes.map(x => ({ ...x, label: `${x.label} of the last month, for every shop and every customer` })), links: links.map(x => ({ ...x, label: 'x' })) },
        'other links': { nodes, links: [...links, { id: 'd', source: 'orders', target: 'clean', label: 'at once' }, { id: 'e', source: 'report', target: 'report', label: 'again' }] },
        'no links': { nodes, links: [] },
        nothing: { nodes: [], links: [] },
        'one node': { nodes: [{ id: 'orders', label: 'Orders' }], links },
        coloured: { nodes: nodes.map((x, i) => ({ ...x, data: [{ color: '#82AD94' }, { customColor: '#ff9800' }, { color: 'navy', textColor: 'yellow' }, {}][i] })), links },
        groups: { nodes, links, clusters: [{ id: 'sources', label: 'Sources', childNodeIds: ['orders', 'customers'] }] },
        'other groups': { nodes, links, clusters: [{ id: 'sources', label: 'Everything we make of them', childNodeIds: ['clean', 'report'], data: { color: '#E7E3D9' } }, { id: 'one', label: '', childNodeIds: ['orders'] }] },
        markup: { nodes: nodes.map(x => ({ ...x, label: `<b>${x.label}</b><br><tspan fill="orange">ran</tspan> &amp; done` })), links },
        sized: { nodes: nodes.map(x => ({ ...x, dimension: { width: 90, height: 60 } })), links },
        'does not fit': { nodes: many, links: manyLinks },
    },
    options: {
        plain: { nodes, links },
        'does not fit': { nodes: many, links: manyLinks },
        'from below': { nodes: many, links: manyLinks, orientation: 'BT' },
        'small map': { nodes, links, showMiniMap: true },
        down: { nodes, links, orientation: 'TB', lines: 'right-angled', draggingEnabled: true },
        'to the left': { nodes, links, orientation: 'RL', lines: 'straight' },
        'the larger way': { nodes: many.slice(0, 6), links: many.slice(1, 6).map((x, i) => ({ source: i, target: x.id })), orientation: 'auto' },
        spaced: { nodes, links, rankPadding: 20, nodePadding: 60 },
        'other labels': { nodes, links, labelSize: 20, labelMaxWidth: 60 },
        highlighted: { nodes, links, highlight: { nodes: ['orders', 'clean'] }, flow: true },
        'view on the highlighted': { nodes: many, links: manyLinks, highlight: { links: [3] }, focus: true, flow: [3] },
    },
    // Turned off, these leave the view where it is, so each state has one of them.
    views: {
        'from its start': { nodes: many, links: manyLinks, autoCenter: true },
        'smaller than readable': { nodes: many, links: manyLinks, autoZoom: true },
        'from its first node': { nodes: many, links: manyLinks, preserveView: true },
        'a small graph': { nodes, links, autoCenter: true, autoZoom: true },
    },
};
