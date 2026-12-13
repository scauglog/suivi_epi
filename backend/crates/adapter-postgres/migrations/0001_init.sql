CREATE TABLE products (
    id             UUID PRIMARY KEY,
    seq            BIGINT GENERATED ALWAYS AS IDENTITY,
    product_name   TEXT NOT NULL,
    manufacturer   TEXT NOT NULL,
    product_type  TEXT NOT NULL,
    description    TEXT NOT NULL DEFAULT '',
    buying_date    DATE NOT NULL,
    lifetime_years BIGINT NOT NULL CHECK (lifetime_years >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE epi_checks (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id UUID NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    date       DATE NOT NULL,
    inspector  TEXT NOT NULL,
    result     TEXT NOT NULL CHECK (result IN ('pass', 'fail')),
    notes      TEXT NOT NULL DEFAULT ''
);

CREATE INDEX epi_checks_product_id_idx ON epi_checks (product_id);
