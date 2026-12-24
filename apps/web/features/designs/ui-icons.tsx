/** Toolbar icons for the designer (Lucide, ISC licence). Static strings from the package, never user input. */
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronLeft,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Italic,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  LockOpen,
  Maximize,
  PaintBucket,
  Plus,
  Redo2,
  Shapes,
  Trash2,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-static";

const ICONS = {
  alignCenter: AlignCenter,
  alignLeft: AlignLeft,
  alignRight: AlignRight,
  centerH: AlignHorizontalJustifyCenter,
  centerV: AlignVerticalJustifyCenter,
  down: ArrowDown,
  up: ArrowUp,
  bold: Bold,
  back: ChevronLeft,
  copy: Copy,
  download: Download,
  eye: Eye,
  eyeOff: EyeOff,
  imagePlus: ImagePlus,
  italic: Italic,
  layers: Layers,
  layout: LayoutGrid,
  templates: LayoutTemplate,
  lock: Lock,
  unlock: LockOpen,
  fit: Maximize,
  background: PaintBucket,
  plus: Plus,
  redo: Redo2,
  elements: Shapes,
  trash: Trash2,
  text: Type,
  undo: Undo2,
  upload: Upload,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
} as const;

export type UiIconName = keyof typeof ICONS;

const sized = Object.fromEntries(
  Object.entries(ICONS).map(([k, svg]) => [k, svg.replace(/width="24"/, 'width="100%"').replace(/height="24"/, 'height="100%"')]),
) as Record<UiIconName, string>;

export function UiIcon({ name, className = "h-4 w-4" }: { name: UiIconName; className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 ${className}`} dangerouslySetInnerHTML={{ __html: sized[name] }} />;
}
