const fs=require('fs');
const p='H:/cse471_new/earth-pulse/src/features/land/LandLayer.jsx';
let t=fs.readFileSync(p,'utf8');
const start = t.indexOf("  const feedState =");
const end = t.indexOf("  const trafficGeoJson = useMemo(");
if(start<0 || end<0 || end<=start){ console.log('NO', start, end); process.exit(1); }
const replacement =   const feedState =
    traffic.error && status === 'error'
      ? 'error'
      : status === 'live' || localSegments.length > 0 || !!position
        ? 'live'
        : status

  useReportStatus({
    state: feedState,
    updatedAt: traffic.updatedAt ?? position?.updatedAt ?? null,
    message: traffic.error || error,
    summary: position
      ? \\ roads A\u00b7 \ incidents within 5 km\
      : 'Waiting for your location to show nearby traffic',
  })

;
fs.writeFileSync(p, t.slice(0,start) + replacement + t.slice(end));
console.log('OK');
