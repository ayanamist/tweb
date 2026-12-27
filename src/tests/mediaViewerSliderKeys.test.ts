import '@/tests/helpers/a11yLayer';
import {IntersectionObserverMock} from '@/tests/mocks/intersectionObserver';
import pressKey from '@/tests/helpers/pressKey';
import {simulateClickEvent} from '@helpers/dom/clickEvent';

let Base: typeof import('@components/mediaViewer/base')['default'];

beforeAll(async() => {
  vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
  vi.stubGlobal('fetch', vi.fn(async() => new Response('', {status: 404})));
  ({default: Base} = await import('@components/mediaViewer/base'));
});

function createViewer() {
  const viewer = new (Base as any)({current: undefined}, []) as any;
  const next = vi.spyOn(viewer.buttons.next, 'click');
  const prev = vi.spyOn(viewer.buttons.prev, 'click');
  viewer.setGlobalListeners();
  return {viewer, next, prev};
}

const keys = {ltr: {next: 'ArrowRight', previous: 'ArrowLeft'}};

function slider(attributes: Record<string, string> = {type: 'range'}) {
  const element = document.createElement('input');
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

test('an arrow on a focused slider steps the slider, it does not page the media', () => {
  const {viewer, next, prev} = createViewer();
  const event = pressKey(slider(), keys.ltr.next);
  pressKey(slider(), keys.ltr.previous);
  pressKey(slider({role: 'slider'}), keys.ltr.next);
  expect(next).not.toHaveBeenCalled();
  expect(prev).not.toHaveBeenCalled();
  expect(event.defaultPrevented).toBe(false);
  viewer.removeGlobalListeners();
});

test('an arrow elsewhere still pages the media', () => {
  const {viewer, next, prev} = createViewer();
  const right = pressKey(document.body, keys.ltr.next);
  pressKey(slider({type: 'text'}), keys.ltr.previous);
  expect(next).toHaveBeenCalledTimes(1);
  expect(prev).toHaveBeenCalledTimes(1);
  expect(right.defaultPrevented).toBe(true);
  viewer.removeGlobalListeners();
});

test.each(['ltr', 'rtl'])('the toolbar restores the initial width and top of a tall photo in %s', (dir) => {
  const {viewer} = createViewer();
  viewer.wholeDiv.dir = dir;
  viewer.setListeners();
  const rect = new DOMRect(475, 80, 50, 600);
  viewer.fitPhotoWidth(rect, viewer.getPhotoReadingWidth(800, 9600, {width: 1000, height: 600}));
  const {x, y, scale} = viewer.transform;
  expect(scale).toBe(8);
  expect(rect.top * scale + y).toBe(80);
  expect(rect.left * scale + x).toBe(300);
  expect(viewer.maxZoom).toBe(8);
  const {minY, maxY} = viewer.getZoomBoundaries();
  expect(minY).toBe(y);
  expect(rect.bottom * scale + maxY).toBe(rect.bottom);
  simulateClickEvent(viewer.buttons.zoomin);
  expect(viewer.transform).toEqual({x: 0, y: 0, scale: 1});
  simulateClickEvent(viewer.buttons.zoomin);
  expect(viewer.transform).toEqual({x, y, scale});
  simulateClickEvent(viewer.buttons.zoomin);
  viewer.fitPhotoWidth(rect, 50);
  expect(viewer.isZooming).toBe(false);
  viewer.removeGlobalListeners();
});

test.each([
  // Source width, height, available width, height, whole-image width, displayed width
  [1080, 1920, 1366, 578, 325, 325],
  [1080, 2400, 1920, 890, 400, 400],
  [1080, 2430, 1920, 890, 395, 395],
  [1080, 2431, 1920, 890, 395, 445],
  [1080, 6000, 1366, 578, 104, 400],
  [1080, 6000, 1920, 1010, 181, 505],
  [1080, 6000, 2560, 1250, 225, 600],
  [1080, 3000, 3840, 1970, 709, 709],
  [1080, 6000, 360, 800, 144, 360],
  [320, 3200, 1920, 890, 89, 320]
])('opens %i × %i in %i × %i from %i to %i px', (w, h, width, height, fitted, expected) => {
  const {viewer} = createViewer();
  const target = viewer.getPhotoReadingWidth(w, h, {width, height});
  viewer.fitPhotoWidth(new DOMRect(0, 80, fitted, height), target);
  expect(viewer.transform.scale * fitted).toBeCloseTo(expected);
  viewer.removeGlobalListeners();
});
