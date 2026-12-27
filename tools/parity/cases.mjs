// Generic ABC fixtures for the parity test (written for this test; no tune from any site).
export const CASES = {
  scale: "X:1\nT:Scale\nM:4/4\nL:1/8\nK:C\nCDEF GABc|\n",
  "no-x-line": "M:2/4\nL:1/8\nK:G\nGA Bc|dB A2|",
  "titled-jig":
    'X:1\nT:The Test Jig\nR:jig\nC:Trad.\nO:Ireland\nM:6/8\nL:1/8\nQ:3/8=100\nK:D\n|:"D"A2B "G"d2e|"D"fed "A"e2d|"D"A2B "G"d2e|1 "A"fed "D"d3:|2 "A"fed "D"d2z||\n|:"D"f2g a2f|"G"g2e "D"f2d|"Em"e2f "A"g2e|"D"fed d3:|\n',
  "two-voices":
    "X:1\nT:Two Voices\nM:3/4\nL:1/4\n%%measurenb 0\n%%score (1 2)\nV:1\nV:2 clef=bass\nK:F\n[V:1]F G A|B c d|c B A|G2 z|\n[V:2]F,, C, F,|B,, F, B,|C, G, C|C,2 z|\n[V:1]A B c|d e f|e d c|f3|]\n[V:2]F, C F|B,, D F|C, E G|F,3|]\n",
  "chords-and-graces":
    'X:1\nT:Ornaments\nM:4/4\nL:1/8\nK:G\n{g}G2 ~B2 [G2 B]2 (3ABc|!trill!d4 [GBd]4|"Am"!p!A2 .B2 "D7"c2 !fermata!d2|]\nw: la la la la la la\n',
  breton: "X:1\nT:An dro de la mer\nR:an dro\nM:4/4\nL:1/8\nK:Ador\nA2 AB c2 BA|G2 GA B2 AG|\n",
  american: "X:1\nT:Mountain Breakdown\nR:old-time reel\nM:2/4\nL:1/8\nK:Amix\nAB cd|e2 ef|g2 fe|dc BA|\n",
  "script-directives":
    'X:1\nT:Probe\n%%beginjs\nglobalThis.ran = true;\n%%endjs\n%%beginsvg\n<script>globalThis.ran = true;</script><g id="evil"/>\n%%endsvg\n%%loadjs ../x.js\nM:4/4\nL:1/8\nQ:"<img src=x onerror=y()>" 1/4=120\nK:C\n"<img src=x onerror=y()>"CDEF GABc|\n',
  "nothing-to-draw": "no tune <b>here</b>",
  "empty-tune": "X:1\nK:C\n",
};
