"use client";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L, { LatLngTuple } from "leaflet";
import { AdventLocation } from '../data/adventLocations';
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import AdventLocationDrawer from "./AdventLocationDrawer";
import AdventSubmitForm from "./AdventSubmitForm";
import Image from "next/image";
import Link from "next/link";
import styles from './adventMap.module.css';
import pageStyles from '../app/advent/style.module.css';

interface AdventMapComponentProps {
  currentDate?: Date;
}

// Seeded random number generator for consistent shuffle
const seededRandom = (seed: number) => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

// Shuffle array with seed for consistent results
const shuffleWithSeed = <T,>(array: T[], seed: number): T[] => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(seededRandom(seed + i) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

interface LocationMetadata {
  number: number;
  revealDate: string;
}

const AdventMapComponent = ({ currentDate }: AdventMapComponentProps) => {
  const [activeLocationId, setActiveLocationId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [visibleLocations, setVisibleLocations] = useState<AdventLocation[]>([]);
  const [allLocationsMetadata, setAllLocationsMetadata] = useState<LocationMetadata[]>([]);
  const [clickedLocationId, setClickedLocationId] = useState<number | null>(null);
  const [collectedLetters, setCollectedLetters] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSortedLetters, setShowSortedLetters] = useState(false);
  const searchParams = useSearchParams();

  const activeLocation: AdventLocation | undefined = visibleLocations.find((loc) => loc.number === activeLocationId);

  const handleLetterSave = (locationId: number, letter: string) => {
    const newLetters = { ...collectedLetters, [locationId]: letter };
    setCollectedLetters(newLetters);
    localStorage.setItem("adventLetters", JSON.stringify(newLetters));
    // Keep the window clicked/open after saving letter
    setClickedLocationId(locationId);
  };

  const handleClearAllLetters = () => {
    if (window.confirm("Opravdu chcete vymazat všechna sesbíraná písmena?")) {
      setCollectedLetters({});
      localStorage.removeItem("adventLetters");
    }
  };

  // Correct order of locations for the solution
  // Tajenka: SVĚTLO SPOJUJE NAŠE SOUSEDY
  const correctOrder = [1, 7, 9, 19, 13, 4, 6, 11, 15, 2, 8, 18, 3, 5, 14, 12, 17, 20, 23, 21, 24, 22, 10, 16];

  // The correct order is revealed on Christmas Eve, i.e. once window 24 is visible
  const isOrderRevealed = visibleLocations.some((loc) => loc.number === 24);

  // Shuffle locations with fixed seed for consistent order
  const shuffledLocations = shuffleWithSeed(allLocationsMetadata, 5000);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        setLoading(true);
        setMounted(true);

        // Load saved letters from localStorage
        const savedLetters = localStorage.getItem("adventLetters");
        if (savedLetters) {
          setCollectedLetters(JSON.parse(savedLetters));
        }

        const testDateParam = searchParams.get('testDate');

        // Fetch metadata for all locations (for calendar grid)
        const metadataResponse = await fetch('/api/advent-metadata');
        if (!metadataResponse.ok) {
          throw new Error('Failed to fetch metadata');
        }
        const metadataData = await metadataResponse.json();
        setAllLocationsMetadata(metadataData.metadata);

        // Fetch full details for visible locations only
        const locationsUrl = testDateParam
          ? `/api/advent-locations?testDate=${testDateParam}`
          : '/api/advent-locations';

        const locationsResponse = await fetch(locationsUrl);
        if (!locationsResponse.ok) {
          throw new Error('Failed to fetch locations');
        }

        const locationsData = await locationsResponse.json();
        setVisibleLocations(locationsData.locations);
        setLoading(false);
      } catch (err) {
        console.error('Error loading locations:', err);
        setError('Nepodařilo se načíst lokace');
        setLoading(false);
      }
    };

    fetchLocations();
  }, [currentDate, searchParams]);

  const handleLocationClick = (locationId: number) => {
    setActiveLocationId(locationId);
    setClickedLocationId(locationId);

    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouchDevice) {
      setTimeout(() => {
        setDrawerOpen(true);
      }, 600);
    } else {
      setDrawerOpen(true);
    }
  };

  if (loading || !mounted) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Načítám adventní mapu...</div>;
  }

  if (error) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'red' }}>{error}</div>;
  }

  const testDateParam = searchParams.get('testDate');
  const center: LatLngTuple = [49.961, 14.072];

  return (
    <>
      {testDateParam && (
        <div style={{
          background: '#c58160',
          color: 'white',
          padding: '0.5rem 1rem',
          textAlign: 'center',
          fontWeight: 'bold',
          fontSize: '0.9rem'
        }}>
          🧪 TESTOVACÍ REŽIM: Simulované datum {new Date(testDateParam).toLocaleDateString('cs-CZ')}
        </div>
      )}
      <div style={{ position: 'relative' }}>
        <MapContainer
          center={center}
          zoom={15}
          className={styles.map}
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {visibleLocations.map((loc) => {
            const iconUrl = `/${loc.number}.png`;
            const numberedIcon = new L.Icon({
              iconUrl,
              iconSize: [60, 60],
              iconAnchor: [16, 32],
              popupAnchor: [0, -32]
            });
            return (
              <Marker
                key={loc.number}
                position={loc.position as LatLngTuple}
                icon={numberedIcon}
                eventHandlers={{
                  click: () => {
                    handleLocationClick(loc.number);
                  }
                }}
              >
                <Popup>{loc.name}</Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
      <h1 className={styles.title} style={{ textAlign: 'center', margin: '3rem auto 1rem' }}>Berounský adventní kalendář</h1>
      <div className={styles.info}>
        <div className={styles.adventCalendar}>
          {shuffledLocations.map((loc) => {
            const isRevealed = visibleLocations.some(v => v.number === loc.number);
            const visibleLocation = visibleLocations.find(v => v.number === loc.number);

            return (
              <div
                key={loc.number}
                className={`${styles.window} ${isRevealed ? styles.windowOpen : styles.windowClosed} ${collectedLetters[loc.number] || clickedLocationId === loc.number ? styles.windowClicked : ''}`}
                onClick={() => isRevealed && handleLocationClick(loc.number)}
              >
                <div className={styles.windowDoorLeft}></div>
                <div className={styles.windowDoorRight}></div>
                <div className={styles.windowNumber}>{loc.number}</div>
                {!isRevealed && <div className={styles.windowLock}>🔒</div>}
                {isRevealed && visibleLocation && (
                  <div className={styles.windowContent}>
                    <h4 className={styles.windowTitle}>{visibleLocation.name}</h4>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ position: 'relative' }}>
          <div className={styles.imageContainer}>
            <Image
              src="/ruk.png"
              alt="Vánoční rukavice"
              fill
              style={{ objectFit: 'cover' }}
            />
          </div>
          <p className={styles.infoText} style={{ marginTop: '3rem' }}>
            Zveme vás na <strong>procházku adventním Berounem</strong>. Každý den <strong>od 1. do 24. prosince</strong> se ve městě rozsvítí jedno nové okno s adventním číslem. Najděte všechna okna, vyluštěte tajenku a hrajte o ceny!
          </p>
          <p className={styles.infoText}>Každý prosincový den až do Štědrého večera zveřejníme, <strong>kde se nově rozsvícené okno nachází</strong>. Vaším úkolem bude místo najít a zapsat si písmenko do tajenky. Některá místa nabídnou i <strong>malé překvapení</strong> – hrnek svařáku, tematickou výstavu, prodej vánočního zboží či speciální prohlídku. </p>
          <p className={styles.infoText}>Pro ty, kteří už mají kalendář plný besídek a vánočních večírků, máme dobrou zprávu - adventní kalendář bude <strong>svítit až do konce prosince</strong>. </p>
          <p className={styles.infoText}>U každého rozsvíceného čísla najdete i <strong>písmeno</strong>. Posbírejte všechna písmena a my na Štědrý den <strong>odhalíme jejich pořadí</strong>, které vám umožní sestavit tajenku.</p>
          <p className={styles.infoText}>
            Písmenka můžete vyplňovat přímo zde na webu, nebo si adventní kalendář
            <a href="/advent.pdf" target="_blank" rel="noopener noreferrer">
              {' '} <span style={{textDecoration: 'underline'}}>stáhněte a vytiskněte zde</span>. 
            </a>
          </p>
        </div>

        {Object.keys(collectedLetters).length > 0 && (
          <div id="sesbirana-pismena" className={styles.collectedLettersSection}>
            <div className={styles.collectedLettersHeader}>
              <h2 className={styles.collectedLettersTitle}>Sesbíraná písmena</h2>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {isOrderRevealed && <button
                  onClick={() => setShowSortedLetters(!showSortedLetters)}
                  style={{
                    background: showSortedLetters ? '#4a7c59' : '#5a9168',
                    color: 'white',
                    border: 'none',
                    padding: '0.5rem 1rem',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    fontSize: '1rem',
                    transition: 'background 0.2s'
                  }}
                  title="Seřadit písmena do správného pořadí"
                  onMouseEnter={(e) => e.currentTarget.style.background = '#3d6649'}
                  onMouseLeave={(e) => e.currentTarget.style.background = showSortedLetters ? '#4a7c59' : '#5a9168'}
                >
                  {showSortedLetters ? 'Skrýt tajenku' : 'Zobrazit tajenku'}
                </button>}
                <button
                  onClick={handleClearAllLetters}
                  className={styles.clearLettersButton}
                  title="Vymazat všechna písmena"
                >
                  Vymazat vše
                </button>
              </div>
            </div>
            <p className={styles.collectedLettersHint}>
              Písmena sesbíraná z jednotlivých míst. Pořadí písmen bude odhaleno na Štědrý den!
            </p>

            <div className={styles.collectedLettersGrid}>
              {(showSortedLetters
                ? correctOrder.map((locationNumber) => ({
                    number: locationNumber,
                    name: visibleLocations.find((loc) => loc.number === locationNumber)?.name ?? "",
                  }))
                : visibleLocations
                    .filter((loc) => collectedLetters[loc.number])
                    .sort((a, b) => a.number - b.number)
              ).map((loc) => {
                const letter = collectedLetters[loc.number];
                return (
                  <div key={loc.number} className={styles.collectedLetterItem}>
                    <div className={styles.collectedLetterNumber}>{loc.number}</div>
                    <div
                      className={styles.collectedLetterBox}
                      style={letter ? undefined : { borderStyle: 'dashed', opacity: 0.6 }}
                      title={letter ? undefined : 'Písmeno z tohoto okna zatím chybí'}
                    >
                      {letter}
                    </div>
                    <div className={styles.collectedLetterName}>{loc.name}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isOrderRevealed && <div className={styles.collectedLettersSection}>
          <h2 className={styles.collectedLettersTitle}>Správné pořadí písmen</h2>
          <p className={styles.collectedLettersHint}>
            Pro ty, kdo vyplňovali adventní kalendář na papíře
          </p>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem',
            justifyContent: 'center',
            alignItems: 'center',
            fontSize: '1.2rem',
            fontWeight: 'bold',
            color: '#1b4a4c'
          }}>
            {correctOrder.map((num, index) => (
              <span key={index} style={{
                background: 'white',
                border: '2px solid #e5816d',
                borderRadius: '6px',
                padding: '0.5rem',
                width: '50px',
                textAlign: 'center',
                display: 'inline-block'
              }}>
                {num}
              </span>
            ))}
          </div>
        </div>}

        <AdventSubmitForm />
        <div className={pageStyles.instructionsLinkContainer}>
          <Link href="/advent_info" className={pageStyles.instructionsLink}>
            Instrukce pro účastníky
          </Link>
        </div>
        <p className={pageStyles.instructionsLinkContainer}>Pravidla hry ke stažení <a href="/pravidla_advent.pdf" download style={{ textDecoration: 'underline' }}>zde</a>.</p>
      </div>
      <AdventLocationDrawer
        open={drawerOpen}
        onOpen={() => setDrawerOpen(true)}
        onClose={() => {
          setDrawerOpen(false);
          // Close window only if no letter is saved
          if (activeLocationId && !collectedLetters[activeLocationId]) {
            setClickedLocationId(null);
          }
        }}
        location={activeLocation}
        savedLetter={activeLocation ? collectedLetters[activeLocation.number] || "" : ""}
        onLetterSave={handleLetterSave}
      />
    </>
  );
}

export default AdventMapComponent;
