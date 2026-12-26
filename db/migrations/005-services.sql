CREATE TABLE visits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 series uuid NOT NULL,
 uid text REFERENCES "user"(id),
 customer text NOT NULL, phone text NOT NULL, site text NOT NULL,
 service text NOT NULL, instructions text NOT NULL,
 tech text NOT NULL REFERENCES members(id),
 day date NOT NULL, slot int NOT NULL CHECK(slot BETWEEN 0 AND 1439),
 duration int NOT NULL CHECK(duration>0 AND slot+duration<=1440),
 fee int NOT NULL CHECK(fee>=0), paid int NOT NULL DEFAULT 0 CHECK(paid BETWEEN 0 AND fee),
 status text NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled','Completed','Cancelled')),
 report text NOT NULL DEFAULT '', closed timestamptz,
 revision int NOT NULL DEFAULT 0
);
CREATE INDEX visits_staff ON visits(tech,day,slot);
CREATE INDEX visits_customer ON visits(uid,day);
CREATE TABLE workdays (
 employee text REFERENCES members(id), day date, state text NOT NULL CHECK(state IN ('Present','Absent','Leave')),
 PRIMARY KEY(employee,day)
);
CREATE TABLE payroll (
 employee text REFERENCES members(id), period date, amount int NOT NULL CHECK(amount>0),
 paid_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
 PRIMARY KEY(employee,period)
);
