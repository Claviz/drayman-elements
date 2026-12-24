export interface DraymanNgxGraph {
    /**
     * List of graph edges: `{ id, source, target, label }`.
     * The source and the target are ids of nodes; an edge to a node that isn't there is left out. It needs no id.
     * Its label is plain text on one line.
     */
    links?: any[];
    /**
     * List of graph nodes: `{ id, label, dimension?: { width, height }, data?: { color, customColor, textColor, tooltip } }`.
     * Nodes are dark with white text, or light with dark text where the text colour around the graph is light, unless `data`
     * gives them a colour. Ids are told apart as text, so 1 and '1' are the same; a node without an id, or with the id of one
     * before it, is left out. `dimension` is the least size of a node: a label that needs more makes it larger.
     * A label breaks into lines at its line breaks and where it is wider than `labelMaxWidth`. It may hold pairs of `<b>`,
     * `<strong>`, `<i>`, `<em>`, `<span>` and `<tspan fill="…">`, and then breaks at `<br>` instead of its line breaks.
     * Entities such as `&amp;` are read. Everything else is shown as text, and nothing in a label runs.
     */
    nodes?: any[];
    /**
     * Groups of nodes, drawn as a box around them with a name: `{ id, label, childNodeIds, data?: { color } }`.
     * A node is in one group, the first that names it. A group holds nodes, not other groups, and of two with the same id
     * only the first is drawn. Its name stays on one line.
     */
    clusters?: any[];
    /**
     * Show/hide minimap. It lies over the graph, in its top right corner.
     */
    showMiniMap?: boolean;
    /**
     * Enable dragging nodes, and groups with their nodes. They stay where they are put until the graph is laid out again:
     * with other nodes, edges or groups, labels or nodes of another size, or another direction, padding or label size.
     */
    draggingEnabled?: boolean;
    /**
     * Show the graph from its start again each time it is laid out again (see `draggingEnabled`), also after the user moved it.
     * Until the user moves the view, a graph is centered, or shown from where it starts when it doesn't fit. Dragging a node
     * doesn't move the view.
     * Turned off, this, `autoZoom` and `preserveView` leave the view as it is: turn them on for the first load only to show
     * the graph once and leave the view to the user from then on.
     */
    autoCenter?: boolean;
    /**
     * Zoom out until the whole graph fits, however small it gets, and do so again each time it is laid out again, also after
     * the user moved it. Without it a graph is made smaller only as long as its labels can be read.
     */
    autoZoom?: boolean;
    /**
     * Keep the first node in full size in the middle of the side the graph starts at (the left one by default) until the
     * user moves the graph, instead of autoCenter/autoZoom.
     */
    preserveView?: boolean;
    /**
     * Direction of the graph: left to right (default), right to left, top to bottom or bottom to top. `auto` takes left to
     * right or top to bottom, the one that shows the graph larger.
     */
    orientation?: 'LR' | 'RL' | 'TB' | 'BT' | 'auto';
    /**
     * How edges are drawn: curved (default), straight, or right-angled with rounded corners. An edge that passes other
     * nodes goes around them.
     */
    lines?: 'curved' | 'straight' | 'right-angled';
    /**
     * Space between a node and the next one along the direction, in pixels. Default 72. Edges with a label and groups take
     * more.
     */
    rankPadding?: number;
    /**
     * Space between nodes beside each other, in pixels. Default 20. A graph with groups takes more.
     */
    nodePadding?: number;
    /**
     * Size of node labels, in pixels. Default 14.
     */
    labelSize?: number;
    /**
     * The widest a line of a node label gets, in pixels. Default 200. A single word may be wider, up to 200, and
     * breaks when it is longer than that. A node with a `dimension.width` breaks its label at that instead.
     */
    labelMaxWidth?: number;
    /**
     * Ids of the nodes and edges to look at: the others fade, and so do groups without any of these nodes. With nodes only,
     * edges between two of them are highlighted too; an edge is highlighted with both its nodes.
     */
    highlight?: { nodes?: any[]; links?: any[]; };
    /**
     * A dot moves along these edges, from source to target. `true` is every highlighted edge, or every edge without a
     * highlight. It isn't shown to users who asked their system for less motion.
     */
    flow?: boolean | any[];
    /**
     * Move the view to the highlighted nodes each time the highlight changes, and back when there is none. When they don't
     * all fit, it shows them from the first one.
     */
    focus?: boolean;
    /**
     * Executed when user clicks on a node.
     */
    onNodeClick?: ElementEvent<{ nodeId: any; }>;
    /**
     * Executed when user clicks on a link.
     * Emits IDs of the source and target nodes and of the link, or the link's index when it has no ID.
     */
    onLinkClick?: ElementEvent<{ sourceNodeId: any; targetNodeId: any; id: any; }>;
}
