CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  venue VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  description TEXT,
  event_date TIMESTAMP NOT NULL,
  total_seats INTEGER NOT NULL CHECK (total_seats >= 1),
  available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
