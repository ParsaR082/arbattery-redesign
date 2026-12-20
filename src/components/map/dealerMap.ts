import type { Map as LeafletMap, Marker, LayerGroup } from 'leaflet';
import type { RankedDealer, UserLocation } from '../../types';
import { escapeHtml, formatDistanceKm } from '../../utils/persian';

interface MapControllerOptions {
  container: HTMLElement;
  onSelectDealer: (dealerId: string) => void;
}

export class DealerMapController {
  private container: HTMLElement;
  private onSelectDealer: (dealerId: string) => void;
  private map: LeafletMap | null = null;
  private L: typeof import('leaflet') | null = null;
  private markersLayer: LayerGroup | null = null;
  private markersById = new Map<string, Marker>();
  private userMarker: Marker | null = null;
  private initPromise: Promise<void> | null = null;
  private resizeTimer = 0;
  private destroyed = false;
  private latestState: {
    dealers: RankedDealer[];
    activeDealerId: string;
    userLocation: UserLocation;
  } | null = null;
  private tileErrorCount = 0;

  constructor({ container, onSelectDealer }: MapControllerOptions) {
    this.container = container;
    this.onSelectDealer = onSelectDealer;
  }

  public async ensureReady(): Promise<void> {
    if (this.map) return;
    if (this.initPromise) return this.initPromise;

    this.destroyed = false;
    this.initPromise = (async () => {
      const [leafletModule] = await Promise.all([
        import('leaflet'),
        import('leaflet/dist/leaflet.css'),
      ]);
      if (this.destroyed || !this.container.isConnected) return;
      const L = leafletModule.default ?? leafletModule;
      this.L = L;

      const initialLat = this.latestState?.userLocation.lat ?? 37.5527;
      const initialLng = this.latestState?.userLocation.lng ?? 45.0761;

      this.container.classList.remove('is-loading');

      const map = L.map(this.container, {
        center: [initialLat, initialLng],
        zoom: 12,
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom: false,
      });

      L.control.zoom({ position: 'bottomleft' }).addTo(map);

      const tileLayer = L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        },
      );

      tileLayer.on('tileerror', () => {
        this.tileErrorCount += 1;
        if (this.tileErrorCount >= 4) {
          this.container.classList.add('is-tile-fallback');
        }
      });

      tileLayer.on('tileload', () => {
        this.container.classList.remove('is-tile-fallback');
      });

      tileLayer.addTo(map);

      this.markersLayer = L.layerGroup().addTo(map);
      this.map = map;

      // Ensure proper sizing once container finishes rendering/revealing
      this.resizeTimer = window.setTimeout(() => {
        if (!this.destroyed && this.map === map) {
          map.invalidateSize();
        }
      }, 200);

      if (this.latestState) {
        this.renderMarkers(
          this.latestState.dealers,
          this.latestState.activeDealerId,
          this.latestState.userLocation,
          true,
        );
      }
    })();

    return this.initPromise;
  }

  public update(
    dealers: RankedDealer[],
    activeDealerId: string,
    userLocation: UserLocation,
    animateCamera = true,
  ): void {
    this.latestState = { dealers, activeDealerId, userLocation };
    if (!this.map || !this.L || !this.markersLayer) return;
    this.renderMarkers(dealers, activeDealerId, userLocation, animateCamera);
  }

  public focusDealer(dealer: RankedDealer): void {
    if (!this.map) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.map.setView([dealer.lat, dealer.lng], 13);
    } else {
      this.map.flyTo([dealer.lat, dealer.lng], 13, {
        duration: 0.75,
        easeLinearity: 0.25,
      });
    }
    const marker = this.markersById.get(dealer.id);
    if (marker) {
      marker.openPopup();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.resizeTimer);
    if (this.map) {
      try {
        this.map.stop();
        this.map.off();
        this.map.remove();
      } catch {
        // Ignore teardown errors if container already detached
      }
      this.map = null;
    }
    this.markersLayer = null;
    this.userMarker = null;
    this.markersById.clear();
    this.initPromise = null;
  }

  private renderMarkers(
    dealers: RankedDealer[],
    activeDealerId: string,
    userLocation: UserLocation,
    animateCamera: boolean,
  ): void {
    const L = this.L;
    const map = this.map;
    const layer = this.markersLayer;
    if (this.destroyed || !L || !map || !layer) return;

    layer.clearLayers();
    this.markersById.clear();

    // User location marker
    if (this.userMarker) {
      this.userMarker.remove();
    }
    const userIcon = L.divIcon({
      className: 'map-user-marker-wrap',
      html: `<div class="map-user-dot" title="موقعیت شما"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    this.userMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: userIcon,
      zIndexOffset: 500,
    }).addTo(map);

    // Dealer markers — bold red pulsing marker for nearest dealer
    for (const dealer of dealers) {
      const isNearest = dealer.isNearest;
      const isActive = dealer.id === activeDealerId;
      const showBoldTag = isNearest || isActive;

      const labelText = isNearest
        ? 'نزدیک‌ترین نمایندگی'
        : isActive
          ? 'شعبه انتخاب‌شده'
          : '';

      const iconHtml = `
        <div class="map-pin ${isNearest ? 'is-nearest' : ''} ${isActive ? 'is-active' : ''}">
          ${isNearest ? '<span class="map-pin-pulse"></span>' : ''}
          <span class="map-pin-core">
            <svg width="${isNearest ? 16 : 12}" height="${isNearest ? 16 : 12}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
            </svg>
          </span>
          ${showBoldTag ? `<span class="map-pin-label">${escapeHtml(labelText)}</span>` : ''}
        </div>
      `;

      const marker = L.marker([dealer.lat, dealer.lng], {
        icon: L.divIcon({
          className: 'map-dealer-marker-wrap',
          html: iconHtml,
          iconSize: isNearest ? [44, 44] : [30, 30],
          iconAnchor: isNearest ? [22, 22] : [15, 15],
        }),
        zIndexOffset: isNearest ? 1200 : isActive ? 900 : 200,
      });

      const popupHtml = `
        <div class="map-popup" dir="rtl">
          <strong class="map-popup-title">${escapeHtml(dealer.name)}</strong>
          <p class="map-popup-address">${escapeHtml(dealer.address)}</p>
          <div class="map-popup-meta">
            <span>فاصله: ${formatDistanceKm(dealer.distanceKm)}</span>
            <span>${dealer.isOpenNow ? 'باز است' : 'بسته است'}</span>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml, { closeButton: false, offset: [0, -14] });

      marker.on('click', () => {
        this.onSelectDealer(dealer.id);
      });

      marker.addTo(layer);
      this.markersById.set(dealer.id, marker);
    }

    const activeDealer = dealers.find((d) => d.id === activeDealerId) ?? dealers[0];
    if (!activeDealer) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animateCamera) {
      // Show active dealer plus nearby same-city dealers cleanly
      const sameCityDealers = dealers.filter((d) => d.cityId === activeDealer.cityId);
      if (sameCityDealers.length > 1) {
        const bounds = L.latLngBounds(
          sameCityDealers.map((d) => [d.lat, d.lng] as [number, number]),
        );
        bounds.extend([userLocation.lat, userLocation.lng]);
        map.fitBounds(bounds, {
          padding: [56, 56],
          maxZoom: 13,
          animate: !reduced,
        });
      } else if (reduced) {
        map.setView([activeDealer.lat, activeDealer.lng], 13);
      } else {
        map.flyTo([activeDealer.lat, activeDealer.lng], 13, {
          duration: 0.85,
          easeLinearity: 0.25,
        });
      }
    }
  }
}
