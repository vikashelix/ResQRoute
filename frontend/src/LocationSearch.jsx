import { useEffect, useState } from 'react'

function LocationSearch({
  label,
  placeholder,
  value,
  onChange,
  onSelect,
}) {
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (value.trim().length < 3) {
      setSuggestions([])
      return
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true)

        const url =
          `https://nominatim.openstreetmap.org/search` +
          `?q=${encodeURIComponent(value)}` +
          `&format=jsonv2` +
          `&limit=5` +
          `&countrycodes=in`

        const response = await fetch(url)

        if (!response.ok) {
          throw new Error('Location search failed')
        }

        const data = await response.json()

        setSuggestions(data)
      } catch (error) {
        console.error(
          'Location search failed:',
          error
        )

        setSuggestions([])
      } finally {
        setLoading(false)
      }
    }, 1000)

    return () => clearTimeout(timer)

  }, [value])

  const selectLocation = (suggestion) => {
    onSelect({
      name: suggestion.display_name,
      coordinates: [
        parseFloat(suggestion.lat),
        parseFloat(suggestion.lon),
      ],
    })

    setSuggestions([])
  }

  return (
    <div className="location-search">

      <label>
        {label}
      </label>

      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(event) =>
          onChange(event.target.value)
        }
      />

      {loading && (
        <div className="search-status">
          Searching...
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="suggestions">

          {suggestions.map((suggestion) => (
            <button
              key={suggestion.place_id}
              type="button"
              className="suggestion"
              onClick={() =>
                selectLocation(suggestion)
              }
            >

              <span className="suggestion-icon">
                📍
              </span>

              <span>
                {suggestion.display_name}
              </span>

            </button>
          ))}

        </div>
      )}

    </div>
  )
}

export default LocationSearch