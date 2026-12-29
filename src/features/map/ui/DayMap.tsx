import 'leaflet/dist/leaflet.css';
import { divIcon, latLngBounds } from 'leaflet';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, ZoomControl } from 'react-leaflet';
import { es } from '../../../shared/i18n';
import { renderIconMarkup } from '../../../shared/ui';
import { END_MARKER_ICONS, type MapPoint } from '../model/dayMapView';
import styles from './map.module.css';

// OpenStreetMap's tile usage policy asks for its attribution and forbids bulk downloads;
// tiles are only fetched as the map is viewed.
const OPEN_STREET_MAP_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OPEN_STREET_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const MAXIMUM_ZOOM = 19;
const SINGLE_POINT_ZOOM = 16;
const BOUNDS_PADDING_PIXELS = 32;
// Keeps the stops clear of the zoom buttons, on the left.
const BOUNDS_LEFT_PADDING_PIXELS = 76;
const MARKER_SIZE_PIXELS = 30;
// Leaflet draws the route outside CSS, so it is given the brand colour read from the tokens.
const ROUTE_COLOR_TOKEN = '--color-primary';
const ROUTE_WEIGHT_PIXELS = 4;
// Only used if called without points, which the screen never does.
const FALLBACK_CENTER: [number, number] = [0, 0];

function readColorToken(token: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}

const MARKER_ICON_SIZE_PIXELS = 16;

/** A numbered circle for a stop; a house, a car or a plane for the day's ends. */
function createMarkerIcon(point: MapPoint) {
  const content =
    point.marker === 'stop'
      ? String(point.order ?? '')
      : renderIconMarkup(END_MARKER_ICONS[point.marker], MARKER_ICON_SIZE_PIXELS);
  return divIcon({
    className: `${styles.marker ?? ''} ${styles[`marker-${point.tone}`] ?? ''}`,
    html: `<span class="${styles.markerNumber ?? ''}">${content}</span>`,
    iconSize: [MARKER_SIZE_PIXELS, MARKER_SIZE_PIXELS],
  });
}

/** What the marker says to screen readers and on hover. */
export function describeMapPoint(point: MapPoint): string {
  return point.order === undefined ? point.title : es.map.markerLabel(point.order, point.title);
}

interface DayMapProps {
  readonly points: readonly MapPoint[];
}

/** Leaflet map with the day's stops numbered and coloured by type, its ends, and the route as a line. */
export default function DayMap({ points }: DayMapProps) {
  const positions = points.map(
    (point) => [point.coordinates.latitude, point.coordinates.longitude] as [number, number],
  );
  const [firstPosition] = positions;
  const hasSeveralPoints = positions.length > 1;
  const viewport = hasSeveralPoints
    ? {
        bounds: latLngBounds(positions),
        boundsOptions: {
          paddingTopLeft: [BOUNDS_LEFT_PADDING_PIXELS, BOUNDS_PADDING_PIXELS] as [number, number],
          paddingBottomRight: [BOUNDS_PADDING_PIXELS, BOUNDS_PADDING_PIXELS] as [number, number],
        },
      }
    : { center: firstPosition ?? FALLBACK_CENTER, zoom: SINGLE_POINT_ZOOM };
  return (
    <MapContainer
      className={styles.map ?? ''}
      {...viewport}
      scrollWheelZoom={false}
      zoomControl={false}
    >
      <ZoomControl zoomInTitle={es.map.zoomIn} zoomOutTitle={es.map.zoomOut} />
      <TileLayer
        // CORS requests let the service worker keep the tiles already seen for offline use.
        crossOrigin
        url={OPEN_STREET_MAP_TILES}
        attribution={OPEN_STREET_MAP_ATTRIBUTION}
        maxZoom={MAXIMUM_ZOOM}
      />
      {hasSeveralPoints && (
        <Polyline
          positions={positions}
          pathOptions={{ color: readColorToken(ROUTE_COLOR_TOKEN), weight: ROUTE_WEIGHT_PIXELS }}
        />
      )}
      {points.map((point, index) => {
        const position = positions[index];
        return position === undefined ? null : (
          <Marker
            key={point.pointId}
            position={position}
            icon={createMarkerIcon(point)}
            title={describeMapPoint(point)}
          >
            <Tooltip>{describeMapPoint(point)}</Tooltip>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
