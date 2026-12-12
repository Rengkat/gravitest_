/**
 * How an AI explanation or model answer can include a DRAWN figure (a construction, a bearing diagram, a circle
 * theorem, a labelled shape). The model puts the figure inside a fenced block tagged "diagram" whose body is JSON;
 * the app draws it as an SVG inside the text. It uses the same drawing items as the Sabi Video whiteboard (see
 * DiagramItem in video-lesson.schema.ts), and the frontend validates every item before drawing, so a malformed
 * figure is simply left out, never shown broken.
 */
export const EXPLAIN_DIAGRAM_PROMPT = [
  'When the question involves a figure — a construction, locus, bearings, a circle theorem, a triangle or any geometry or graph the student should SEE — include a drawn diagram as part of your explanation, placed where it helps, by writing a fenced block like this (the language tag must be exactly diagram):',
  '```diagram',
  '{"items":[{"kind":"point","name":"A","x":20,"y":15},{"kind":"line","x1":20,"y1":15,"x2":62,"y2":15,"dashed":false},{"kind":"arc","cx":20,"cy":15,"r":30,"from":0,"to":70},{"kind":"angle","x":20,"y":15,"from":0,"to":50,"label":"50°"},{"kind":"label","x":41,"y":11,"text":"7 cm"}]}',
  '```',
  'The drawing board is 100 wide (x) by 70 high (y), origin bottom-left, y pointing UP, angles in degrees anticlockwise from the positive x-axis. Choose a scale so the whole figure fits (for example 1 cm = 6 units) and compute every coordinate exactly with trigonometry, so lengths and angles in the picture match the numbers in the question. Item kinds: point (name,x,y), line (x1,y1,x2,y2,dashed), arc (cx,cy,r,from,to — a compass arc or circle, anticlockwise; 0 to 360 is a full circle), angle (x,y,from,to,label), label (x,y,text). Use dashed lines for construction lines. Names and labels are plain text, never LaTeX. Keep it under 40 items. Only draw a diagram when it genuinely helps; never draw one for a question that has nothing to draw. Keep the working in words and numbers beside the figure.',
].join('\n');
