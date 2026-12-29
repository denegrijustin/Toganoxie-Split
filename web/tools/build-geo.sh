#!/usr/bin/env bash
# Builds the static map files in public/data from official shapefiles.
# Usage: tools/build-geo.sh <folder with unzipped shapefiles, one subfolder per source>
#   z, c, mz, oz, fz   NWS public zones, counties, coastal, offshore and fire zones (weather.gov/gis)
#   st                 Census 2024 states 1:5m        pv, ct, lk, rd, bl   Natural Earth provinces, countries, lakes, roads, borders
set -euo pipefail
G=$1; O=$(dirname "$0")/../public/data; T=$(mktemp -d); M="npx mapshaper"
$M -i "$G"/z/*.shp -each 'id=STATE+"Z"+ZONE' -filter-fields id -o "$T/z.json" format=geojson &
$M -i "$G"/mz/*.shp -each 'id=ID' -filter '!!id' -filter-fields id -o "$T/mz.json" format=geojson &
$M -i "$G"/oz/*.shp -each 'id=ID' -filter '!!id' -filter-fields id -o "$T/oz.json" format=geojson &
wait
$M -i "$T/z.json" "$T/mz.json" "$T/oz.json" combine-files -merge-layers force name=zones -dissolve id -simplify weighted interval=2000 keep-shapes -o "$O/zones-forecast.json" format=topojson quantization=30000 id-field=id &
$M -i "$G"/c/*.shp -each 'id=STATE+"C"+FIPS.slice(2)' -filter-fields id -dissolve id -simplify weighted interval=900 keep-shapes -o "$O/zones-county.json" format=topojson quantization=30000 id-field=id &
$M -i "$G"/fz/*.shp -each 'id=STATE+"Z"+ZONE' -filter-fields id -dissolve id -simplify weighted interval=1200 keep-shapes -o "$O/zones-fire.json" format=topojson quantization=30000 id-field=id &
# Built-in basemap for national and regional views
B=-175,10,-48,76
$M -i "$G"/st/*.shp -proj wgs84 -filter-fields STUSPS -simplify weighted interval=700 keep-shapes -o "$T/us.json" format=geojson &
$M -i "$G"/pv/*.shp -filter 'adm0_a3=="CAN"||adm0_a3=="MEX"' -filter-fields -clip bbox=$B -o "$T/pv.json" format=geojson &
$M -i "$G"/ct/*.shp -filter 'ADM0_A3!="USA"&&ADM0_A3!="CAN"&&ADM0_A3!="MEX"' -clip bbox=$B -filter-fields -o "$T/ct.json" format=geojson &
$M -i "$G"/lk/*.shp -clip bbox=-170,14,-50,72 -filter-fields -o "$T/lk.json" format=geojson &
$M -i "$G"/rd/*.shp -filter 'country=="United States"&&this.properties["class"]=="Interstate"' -filter-fields -dissolve -simplify interval=900 -o "$T/rd.json" format=geojson &
wait
$M -i "$G"/bl/*.shp -clip bbox=$B -filter-fields -dissolve -o "$T/bl.json" format=geojson
$M -i "$T/us.json" -innerlines -each 'k="s"' -o "$T/usl.json" format=geojson
$M -i "$T/pv.json" -innerlines -each 'k="s"' -o "$T/pvl.json" format=geojson
$M -i "$T/us.json" "$T/pv.json" "$T/ct.json" combine-files -merge-layers force -dissolve2 gap-fill-area=3000km2 -each 'k="land"' -o "$T/land.json" format=geojson
$M -i "$T/lk.json" -dissolve -each 'k="lake"' -o "$T/lake.json" format=geojson
$M -i "$T/usl.json" "$T/pvl.json" combine-files -merge-layers force name=state -dissolve -o "$T/state.json" format=geojson
$M -i "$T/land.json" "$T/lake.json" "$T/state.json" "$T/rd.json" "$T/bl.json" combine-files -rename-layers land,lake,state,road,border -o "$O/base.json" format=topojson quantization=30000
$M -i "$G"/st/*.shp -filter-fields NAME -points inner -each 'n=NAME' -filter-fields n -o "$O/states.json" format=geojson precision=0.01
rm -r "$T"
