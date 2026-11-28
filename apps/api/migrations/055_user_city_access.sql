-- Multi-city access for users
CREATE TABLE IF NOT EXISTS user_city_access (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, city_id)
);

CREATE INDEX IF NOT EXISTS idx_user_city_access_user_id ON user_city_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_city_access_city_id ON user_city_access(city_id);
