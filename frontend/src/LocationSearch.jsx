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

  // ========================================
  // TRACK WHETHER USER SELECTED A SUGGESTION
  // ========================================

  const [locationSelected, setLocationSelected] =
    useState(false)

  // ========================================
  // SEARCH LOCATIONS
  // ========================================

  useEffect(() => {

    // If the user just selected a location,
    // don't search again.
    if (locationSelected) {
      return
    }

    // Don't search for very short text.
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

        const response =
          await fetch(url)

        if (!response.ok) {

          throw new Error(
            'Location search request failed'
          )
        }

        const data =
          await response.json()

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

    return () => {
      clearTimeout(timer)
    }

  }, [
    value,
    locationSelected,
  ])

  // ========================================
  // HANDLE USER TYPING
  // ========================================

  const handleInputChange = (event) => {

    // The user is typing again,
    // so we are no longer in the
    // "location selected" state.
    setLocationSelected(false)

    setSuggestions([])

    onChange(
      event.target.value
    )
  }

  // ========================================
  // SELECT LOCATION
  // ========================================

  const selectLocation = (
    suggestion
  ) => {

    setLocationSelected(true)

    setSuggestions([])

    setLoading(false)

    onSelect({
      name:
        suggestion.display_name,

      coordinates: [
        parseFloat(
          suggestion.lat
        ),

        parseFloat(
          suggestion.lon
        ),
      ],
    })
  }

  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <div className="location-search">

      <label>
        {label}
      </label>

      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={
          handleInputChange
        }
      />

      {loading && (

        <div className="search-status">
          Searching...
        </div>

      )}

      {suggestions.length > 0 && (

        <div className="suggestions">

          {suggestions.map(
            (suggestion) => (

              <button
                type="button"
                key={
                  suggestion.place_id
                }
                className="suggestion"
                onClick={() =>
                  selectLocation(
                    suggestion
                  )
                }
              >

                <span className="suggestion-icon">
                  📍
                </span>

                <span>
                  {
                    suggestion.display_name
                  }
                </span>

              </button>

            )
          )}

        </div>

      )}

    </div>
  )
}

export default LocationSearch