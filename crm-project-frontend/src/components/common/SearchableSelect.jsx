import React, { useState, useEffect, useRef, useMemo } from "react";
import Select from "react-select";

/**
 * Reusable server-searchable react-select dropdown for large datasets.
 * Keeps typed search text visible and performs 250ms debounced
 * `?search=...&limit=50` queries with AbortController cancellation.
 */
export default function SearchableSelect({
  value = "",
  selectedOption = null,
  onChange,
  fetchUrl,
  token = "",
  initialOptions = [],
  mapOption,
  placeholder = "Search and select...",
  isDisabled = false,
  isClearable = true,
  required = false,
  name = "",
  className = "text-sm",
  styles = null,
  noOptionsMessage = "No matching records found",
}) {
  const [inputValue, setInputValue] = useState("");
  const [remoteOptions, setRemoteOptions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvedFallback, setResolvedFallback] = useState(null);
  const abortControllerRef = useRef(null);
  const debounceTimerRef = useRef(null);

  const defaultMapper = useMemo(
    () =>
      mapOption ||
      ((item) => ({
        value: item.id,
        label: item.company_name || item.name || `#${item.id}`,
        raw: item,
      })),
    [mapOption]
  );

  // Merge initialOptions + remoteOptions without duplicates
  const mergedOptions = useMemo(() => {
    const source = inputValue.trim().length > 0 ? remoteOptions : initialOptions;
    const seen = new Set();
    const list = [];
    for (const opt of source) {
      if (!opt) continue;
      const key = String(opt.value);
      if (!seen.has(key)) {
        seen.add(key);
        list.push(opt);
      }
    }
    return list;
  }, [inputValue, remoteOptions, initialOptions]);

  // Resolve current value from mergedOptions, passed selectedOption, or single-record fetch
  const currentOption = useMemo(() => {
    if (value === "" || value === null || value === undefined) return null;
    const strVal = String(value);
    const found =
      mergedOptions.find((o) => String(o.value) === strVal) ||
      initialOptions.find((o) => String(o.value) === strVal) ||
      remoteOptions.find((o) => String(o.value) === strVal);
    if (found) return found;
    if (selectedOption && String(selectedOption.value) === strVal) return selectedOption;
    if (resolvedFallback && String(resolvedFallback.value) === strVal) return resolvedFallback;
    return null;
  }, [value, mergedOptions, initialOptions, remoteOptions, selectedOption, resolvedFallback]);

  // If editing an existing ID outside initial 100 items and no selectedOption provided, fetch that single record
  useEffect(() => {
    if (value === "" || value === null || value === undefined || !fetchUrl) return;
    if (currentOption) return;

    const strVal = String(value);
    if (!/^\d+$/.test(strVal)) return;

    const controller = new AbortController();
    const cleanBase = fetchUrl.split("?")[0].replace(/\/$/, "");
    fetch(`${cleanBase}/${strVal}/`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.id) {
          setResolvedFallback(defaultMapper(data));
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [value, fetchUrl, token, currentOption, defaultMapper]);

  // Debounced (250ms) server-side ?search=...&limit=50 lookup with AbortController
  useEffect(() => {
    const query = inputValue.trim();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!query || !fetchUrl) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setIsSearching(false);
      setRemoteOptions([]);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsSearching(true);
      const separator = fetchUrl.includes("?") ? "&" : "?";
      const url = `${fetchUrl}${separator}search=${encodeURIComponent(query)}&limit=50`;

      fetch(url, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          const items = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
          setRemoteOptions(items.map(defaultMapper));
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setRemoteOptions([]);
          }
        })
        .finally(() => {
          if (abortControllerRef.current === controller) {
            setIsSearching(false);
          }
        });
    }, 250);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [inputValue, fetchUrl, token, defaultMapper]);

  // Abort any pending request on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return (
    <div className="relative">
      <Select
        name={name}
        value={currentOption}
        options={mergedOptions}
        inputValue={inputValue}
        onInputChange={(val, meta) => {
          if (meta.action === "input-change") {
            setInputValue(val);
          } else if (meta.action === "menu-close") {
            setInputValue("");
          }
        }}
        onChange={(opt) => {
          setInputValue("");
          if (onChange) onChange(opt);
        }}
        filterOption={() => true}
        isLoading={isSearching}
        isDisabled={isDisabled}
        isClearable={isClearable}
        placeholder={placeholder}
        noOptionsMessage={() => (isSearching ? "Searching..." : noOptionsMessage)}
        className={className}
        styles={styles || undefined}
      />
      {required && (
        <input
          tabIndex={-1}
          autoComplete="off"
          style={{
            opacity: 0,
            width: "100%",
            height: 0,
            position: "absolute",
            bottom: 0,
            left: 0,
            pointerEvents: "none",
          }}
          value={value || ""}
          onChange={() => {}}
          required
        />
      )}
    </div>
  );
}
