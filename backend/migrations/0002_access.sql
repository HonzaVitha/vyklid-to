CREATE TABLE job_access (
job_id TEXT PRIMARY KEY REFERENCES jobs(id),
floor INTEGER,
elevator TEXT CHECK(elevator IN ('none','small','large','unknown')),
carry_distance_m INTEGER CHECK(carry_distance_m>=0),
narrow_access INTEGER CHECK(narrow_access IN (0,1)),
heavy_items INTEGER CHECK(heavy_items IN (0,1)),
disassembly INTEGER CHECK(disassembly IN (0,1)),
parking_available INTEGER CHECK(parking_available IN (0,1)),
multiple_floors INTEGER CHECK(multiple_floors IN (0,1)),
access_notes TEXT
);
CREATE TABLE job_work_actuals (
job_id TEXT PRIMARY KEY REFERENCES jobs(id),
carry_person_minutes INTEGER CHECK(carry_person_minutes>=0),
loading_person_minutes INTEGER CHECK(loading_person_minutes>=0),
disassembly_person_minutes INTEGER CHECK(disassembly_person_minutes>=0),
actual_volume_m3 REAL CHECK(actual_volume_m3>=0),
actual_weight_kg INTEGER CHECK(actual_weight_kg>=0)
);
