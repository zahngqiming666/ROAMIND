-- Existing routes, itinerary days and saved order snapshots retain unknown values.
ALTER TABLE tour_products ADD COLUMN suitable_for TEXT;
ALTER TABLE tour_itinerary_days ADD COLUMN activity_intensity TEXT
  CHECK (activity_intensity IS NULL OR activity_intensity IN ('轻松','适中','较高'));
ALTER TABLE tour_itinerary_days ADD COLUMN free_time_windows TEXT
  CHECK (free_time_windows IS NULL OR json_type(free_time_windows) = 'array');
