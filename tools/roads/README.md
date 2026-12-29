Road network © OpenStreetMap contributors. ODbL 1.0, https://www.openstreetmap.org/copyright
The derived database is published at /assets/cz-261228.bin (gzip, schema in road-worker.js).
Geofabrik Czech Republic extract czech-republic-261228.osm.pbf, MD5 ccab25cd0a8d7c7cbb2222a54b9842f8.
Run tools/osm-roads.py with the PBF path and redirect stdout to /tmp/ways, then compile tools/roads.cpp.
Compress its binary output with gzip -6nc and split -d -b 480000 --additional-suffix=.part into map parts.
Includes one-way roads, no turn restrictions, truck access, service roads or traffic. Approximate pricing only.
Separate xy parts are ČÚZK RÚIAN 20261130. Run tools/address-coordinates.py after building the matching address shards.
Update checksums, versions and route fixtures together when refreshing.
