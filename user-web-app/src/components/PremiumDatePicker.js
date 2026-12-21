import React, { useState, useRef, useEffect } from 'react';

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

// Timezone-safe YYYY-MM-DD parser and validator (preserves exact calendar date)
const parseDateParts = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const y = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10) - 1; // 0-based month
  const d = Number.parseInt(match[3], 10);
  const testDate = new Date(y, m, d);
  if (testDate.getFullYear() === y && testDate.getMonth() === m && testDate.getDate() === d) {
    return { year: y, month: m, day: d };
  }
  return null;
};

const formatCalendarDate = (year, monthIndex, day) =>
  `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const getSelectableOptionColor = (isDisabled, isSelected, disabledColor = 'rgba(255,255,255,0.2)') => {
  if (isDisabled) return disabledColor;
  if (isSelected) return 'var(--accent-primary, #e50914)';
  return 'var(--text-primary, #ffffff)';
};

const getDayCellColor = (isDisabled, isSelected) => {
  if (isDisabled) return 'rgba(255,255,255,0.2)';
  if (isSelected) return '#ffffff';
  return 'var(--text-primary, #ffffff)';
};

const buildYearOptions = (effectiveMaxYear, minYear) => {
  const options = [];
  for (let y = effectiveMaxYear; y >= minYear; y--) {
    options.push(y);
  }
  return options;
};

const MonthOptionButton = ({ label, isSelected, isDisabled, onSelect }) => (
  <button
    type="button"
    disabled={isDisabled}
    onClick={onSelect}
    style={{
      width: '100%',
      border: 'none',
      textAlign: 'left',
      padding: '7px 10px',
      borderRadius: '6px',
      fontSize: '12.5px',
      fontWeight: isSelected ? 700 : 500,
      color: getSelectableOptionColor(isDisabled, isSelected),
      background: isSelected ? 'rgba(229, 9, 20, 0.15)' : 'transparent',
      cursor: isDisabled ? 'not-allowed' : 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: '2px',
      opacity: isDisabled ? 0.35 : 1
    }}
    onMouseEnter={(e) => {
      if (!isSelected && !isDisabled) {
        e.currentTarget.style.background = 'rgba(229, 9, 20, 0.12)';
      }
    }}
    onMouseLeave={(e) => {
      if (!isSelected && !isDisabled) {
        e.currentTarget.style.background = 'transparent';
      }
    }}
  >
    <span>{label}</span>
    {isSelected && <i className="fa-solid fa-check" style={{ fontSize: '10px' }} />}
  </button>
);

const YearOptionButton = ({ year, isSelected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    style={{
      width: '100%',
      border: 'none',
      textAlign: 'left',
      padding: '7px 10px',
      borderRadius: '6px',
      fontSize: '12.5px',
      fontWeight: isSelected ? 700 : 500,
      color: getSelectableOptionColor(false, isSelected),
      background: isSelected ? 'rgba(229, 9, 20, 0.15)' : 'transparent',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: '2px'
    }}
    onMouseEnter={(e) => {
      if (!isSelected) {
        e.currentTarget.style.background = 'rgba(229, 9, 20, 0.12)';
      }
    }}
    onMouseLeave={(e) => {
      if (!isSelected) {
        e.currentTarget.style.background = 'transparent';
      }
    }}
  >
    <span>{year}</span>
    {isSelected && <i className="fa-solid fa-check" style={{ fontSize: '10px' }} />}
  </button>
);

const CalendarDayButton = ({ dayNum, isSelected, isDisabled, onSelect }) => (
  <button
    type="button"
    disabled={isDisabled}
    onClick={onSelect}
    style={{
      textAlign: 'center',
      padding: '8px 0',
      fontSize: '13px',
      fontWeight: isSelected ? 700 : 500,
      borderRadius: '8px',
      border: 'none',
      backgroundColor: isSelected ? 'var(--accent-primary, #e50914)' : 'transparent',
      color: getDayCellColor(isDisabled, isSelected),
      cursor: isDisabled ? 'not-allowed' : 'pointer',
      transition: 'all 0.15s ease',
      outline: 'none',
      opacity: isDisabled ? 0.35 : 1,
      boxShadow: isSelected ? '0 4px 12px rgba(229, 9, 20, 0.4)' : 'none'
    }}
    onMouseEnter={(e) => {
      if (!isSelected && !isDisabled) {
        e.currentTarget.style.backgroundColor = 'rgba(229, 9, 20, 0.15)';
        e.currentTarget.style.color = 'var(--accent-primary, #e50914)';
      }
    }}
    onMouseLeave={(e) => {
      if (!isSelected && !isDisabled) {
        e.currentTarget.style.backgroundColor = 'transparent';
        e.currentTarget.style.color = 'var(--text-primary, #ffffff)';
      }
    }}
  >
    {dayNum}
  </button>
);

const DatePickerTrigger = ({ value, placeholder, disabled, isOpen, onToggle, onClear }) => (
  <div
    style={{
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '12px 16px',
      backgroundColor: 'var(--bg-secondary, rgba(255,255,255,0.05))',
      border: isOpen ? '1px solid var(--accent-primary, #e50914)' : '1px solid var(--border-color, rgba(255,255,255,0.12))',
      borderRadius: '10px',
      color: value ? 'var(--text-primary, #ffffff)' : 'var(--text-secondary, #94a3b8)',
      fontSize: '14px',
      fontWeight: 500,
      outline: 'none',
      boxShadow: isOpen ? '0 0 0 3px rgba(229, 9, 20, 0.25), 0 8px 20px rgba(0,0,0,0.3)' : 'none',
      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      opacity: disabled ? 0.6 : 1,
      userSelect: 'none'
    }}
  >
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      style={{
        flex: 1,
        background: 'none',
        border: 'none',
        padding: 0,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        color: 'inherit',
        fontSize: 'inherit',
        fontWeight: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        textAlign: 'left',
        outline: 'none'
      }}
    >
      <i className="fa-regular fa-calendar-days" style={{ color: 'var(--accent-primary, #e50914)', fontSize: '15px' }} />
      <span>{value || placeholder}</span>
    </button>
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '8px' }}>
      {value && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
          style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', fontSize: '13px', color: 'var(--text-secondary)', cursor: 'pointer' }}
          title="Clear date"
          aria-label="Clear date"
        >
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        aria-label="Toggle calendar"
        style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', cursor: disabled ? 'not-allowed' : 'pointer' }}
      >
        <i
          className="fa-solid fa-chevron-down"
          aria-hidden="true"
          style={{
            fontSize: '12px',
            color: isOpen ? 'var(--accent-primary, #e50914)' : 'var(--text-secondary, #94a3b8)',
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.25s ease'
          }}
        />
      </button>
    </div>
  </div>
);

const getDropdownTriggerStyle = (isDropdownOpen) => ({
  background: isDropdownOpen ? 'rgba(229, 9, 20, 0.15)' : 'rgba(255, 255, 255, 0.08)',
  border: isDropdownOpen ? '1px solid var(--accent-primary, #e50914)' : '1px solid var(--border-color, rgba(255,255,255,0.12))',
  color: 'var(--text-primary, #ffffff)',
  borderRadius: '8px',
  padding: '5px 10px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  outline: 'none',
  transition: 'all 0.15s ease'
});

const getDropdownChevronStyle = (isDropdownOpen) => ({
  fontSize: '10px',
  transform: isDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
  transition: 'transform 0.2s ease',
  color: isDropdownOpen ? 'var(--accent-primary, #e50914)' : 'var(--text-secondary, #94a3b8)'
});

const isAfterOrSameMonth = (year, month, limitYear, limitMonth) =>
  year > limitYear || (year === limitYear && month >= limitMonth);

const MonthDropdown = ({ monthRef, currentYear, currentMonth, isMonthOpen, cutoffYear, cutoffMonth, onToggle, onSelectMonth }) => (
  <div style={{ position: 'relative' }} ref={monthRef}>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      style={getDropdownTriggerStyle(isMonthOpen)}
    >
      <span>{MONTHS[currentMonth]}</span>
      <i className="fa-solid fa-chevron-down" style={getDropdownChevronStyle(isMonthOpen)} />
    </button>

    {isMonthOpen && (
      <div style={{
        position: 'absolute',
        top: 'calc(100% + 4px)',
        left: 0,
        zIndex: 2100,
        minWidth: '130px',
        backgroundColor: 'var(--bg-secondary, #1e1e24)',
        border: '1px solid var(--border-color, rgba(255,255,255,0.15))',
        borderRadius: '10px',
        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255,255,255,0.06)',
        padding: '4px',
        maxHeight: '200px',
        overflowY: 'auto'
      }}>
        {MONTHS.map((m, idx) => (
          <MonthOptionButton
            key={m}
            label={m}
            isSelected={idx === currentMonth}
            isDisabled={currentYear === cutoffYear && idx > cutoffMonth}
            onSelect={(e) => {
              e.stopPropagation();
              onSelectMonth(idx);
            }}
          />
        ))}
      </div>
    )}
  </div>
);

const YearDropdown = ({ yearRef, currentYear, yearOptions, isYearOpen, onToggle, onSelectYear }) => (
  <div style={{ position: 'relative' }} ref={yearRef}>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      style={getDropdownTriggerStyle(isYearOpen)}
    >
      <span>{currentYear}</span>
      <i className="fa-solid fa-chevron-down" style={getDropdownChevronStyle(isYearOpen)} />
    </button>

    {isYearOpen && (
      <div style={{
        position: 'absolute',
        top: 'calc(100% + 4px)',
        right: 0,
        zIndex: 2100,
        minWidth: '96px',
        backgroundColor: 'var(--bg-secondary, #1e1e24)',
        border: '1px solid var(--border-color, rgba(255,255,255,0.15))',
        borderRadius: '10px',
        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255,255,255,0.06)',
        padding: '4px',
        maxHeight: '190px',
        overflowY: 'auto'
      }}>
        {yearOptions.map((y) => (
          <YearOptionButton
            key={y}
            year={y}
            isSelected={y === currentYear}
            onSelect={(e) => {
              e.stopPropagation();
              onSelectYear(y);
            }}
          />
        ))}
      </div>
    )}
  </div>
);

const DatePickerPanel = ({
  monthRef,
  yearRef,
  currentYear,
  currentMonth,
  cutoffYear,
  cutoffMonth,
  isMonthOpen,
  isYearOpen,
  yearOptions,
  nextDisabled,
  firstDayIndex,
  daysInMonth,
  prevMonthDays,
  selectedDay,
  selectedMonth,
  selectedYear,
  footerActionLabel,
  isDayDisabled,
  onPrevMonth,
  onNextMonth,
  onToggleMonth,
  onSelectMonth,
  onToggleYear,
  onSelectYear,
  onSelectDay,
  onClear,
  onYesterday
}) => (
  <div style={{
    position: 'absolute',
    top: 'calc(100% + 6px)',
    left: 0,
    zIndex: 1000,
    width: '320px',
    backgroundColor: 'var(--bg-secondary, #18181c)',
    border: '1px solid var(--border-color, rgba(255,255,255,0.15))',
    borderRadius: '14px',
    boxShadow: '0 16px 40px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.08)',
    padding: '16px',
    animation: 'calendarFadeIn 0.2s ease-out'
  }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
      <button
        type="button"
        onClick={onPrevMonth}
        style={{
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
          borderRadius: '8px',
          width: '32px',
          height: '32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-primary)',
          cursor: 'pointer'
        }}
      >
        <i className="fa-solid fa-chevron-left" style={{ fontSize: '12px' }} />
      </button>

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <MonthDropdown
          monthRef={monthRef}
          currentYear={currentYear}
          currentMonth={currentMonth}
          isMonthOpen={isMonthOpen}
          cutoffYear={cutoffYear}
          cutoffMonth={cutoffMonth}
          onToggle={onToggleMonth}
          onSelectMonth={onSelectMonth}
        />
        <YearDropdown
          yearRef={yearRef}
          currentYear={currentYear}
          yearOptions={yearOptions}
          isYearOpen={isYearOpen}
          onToggle={onToggleYear}
          onSelectYear={onSelectYear}
        />
      </div>

      <button
        type="button"
        disabled={nextDisabled}
        onClick={onNextMonth}
        style={{
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
          borderRadius: '8px',
          width: '32px',
          height: '32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: nextDisabled ? 'rgba(255,255,255,0.2)' : 'var(--text-primary)',
          cursor: nextDisabled ? 'not-allowed' : 'pointer',
          opacity: nextDisabled ? 0.4 : 1
        }}
      >
        <i className="fa-solid fa-chevron-right" style={{ fontSize: '12px' }} />
      </button>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center', marginBottom: '8px' }}>
      {DAYS.map(day => (
        <div key={day} style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary, #94a3b8)', padding: '4px 0' }}>
          {day}
        </div>
      ))}
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
      {Array.from({ length: firstDayIndex }).map((_, idx) => {
        const dayNum = prevMonthDays - firstDayIndex + idx + 1;
        return (
          <div key={`prev-${dayNum}`} style={{ textAlign: 'center', padding: '8px 0', fontSize: '13px', color: 'rgba(255,255,255,0.2)', cursor: 'default' }}>
            {dayNum}
          </div>
        );
      })}

      {Array.from({ length: daysInMonth }, (_, idx) => {
        const dayNum = idx + 1;
        return (
          <CalendarDayButton
            key={`day-${dayNum}`}
            dayNum={dayNum}
            isDisabled={isDayDisabled(dayNum)}
            isSelected={selectedDay === dayNum && selectedMonth === currentMonth && selectedYear === currentYear}
            onSelect={() => onSelectDay(dayNum)}
          />
        );
      })}
    </div>

    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border-color, rgba(255,255,255,0.08))' }}>
      <button
        type="button"
        onClick={onClear}
        style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
      >
        Clear
      </button>
      <button
        type="button"
        onClick={onYesterday}
        style={{ background: 'none', border: 'none', color: 'var(--accent-primary, #e50914)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
      >
        {footerActionLabel}
      </button>
    </div>
  </div>
);

const PremiumDatePicker = ({
  value,
  onChange,
  placeholder = "Select Date of Birth",
  disabled = false,
  className = "",
  style = {},
  minYear = 1940,
  maxYear = new Date().getFullYear(),
  minAge = 0
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  const [isYearOpen, setIsYearOpen] = useState(false);

  const containerRef = useRef(null);
  const monthRef = useRef(null);
  const yearRef = useRef(null);

  const todayObj = new Date();
  const todayYear = todayObj.getFullYear();
  const todayMonth = todayObj.getMonth();
  const todayDay = todayObj.getDate();

  // Cutoff date based on minAge (e.g., must be at least 16 years old)
  const cutoffDate = new Date(todayYear - minAge, todayMonth, todayDay);
  const cutoffYear = cutoffDate.getFullYear();
  const cutoffMonth = cutoffDate.getMonth();
  const cutoffDay = cutoffDate.getDate();
  const cutoffStr = formatCalendarDate(cutoffYear, cutoffMonth, cutoffDay);

  // Default selection date (cutoff date if minAge > 0, otherwise yesterday)
  const yesterdayDate = new Date(todayYear, todayMonth, todayDay - 1);
  const yesterdayYear = yesterdayDate.getFullYear();
  const yesterdayMonth = yesterdayDate.getMonth();
  const yesterdayDay = yesterdayDate.getDate();
  const yesterdayStr = formatCalendarDate(yesterdayYear, yesterdayMonth, yesterdayDay);

  const defaultYear = minAge > 0 ? cutoffYear : yesterdayYear;
  const defaultMonth = minAge > 0 ? cutoffMonth : yesterdayMonth;
  const defaultStr = minAge > 0 ? cutoffStr : yesterdayStr;

  const isRestricted = (y, m, d) => formatCalendarDate(y, m, d) > cutoffStr;

  // Parse initial date string (YYYY-MM-DD) without Date string conversion
  const initialParts = parseDateParts(value);
  const [currentMonth, setCurrentMonth] = useState(initialParts?.month ?? defaultMonth);
  const [currentYear, setCurrentYear] = useState(initialParts?.year ?? defaultYear);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const parts = value ? parseDateParts(value) : null;
    if (!parts) return;
    const formatted = formatCalendarDate(parts.year, parts.month, parts.day);
    if (formatted > cutoffStr) {
      onChangeRef.current({ target: { value: defaultStr } });
      return;
    }
    setCurrentMonth(parts.month);
    setCurrentYear(parts.year);
  }, [value, cutoffStr, defaultStr]);

  // Outside click listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsMonthOpen(false);
        setIsYearOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const closeSubMenus = () => {
    setIsMonthOpen(false);
    setIsYearOpen(false);
  };

  const handlePrevMonth = () => {
    closeSubMenus();
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
      return;
    }
    setCurrentMonth(prev => prev - 1);
  };

  const nextMonthDisabled = isAfterOrSameMonth(currentYear, currentMonth, cutoffYear, cutoffMonth);

  const handleNextMonth = () => {
    closeSubMenus();
    if (nextMonthDisabled) return;
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
      return;
    }
    setCurrentMonth(prev => prev + 1);
  };

  const handleSelectDay = (day) => {
    if (isRestricted(currentYear, currentMonth, day)) return;

    const formatted = formatCalendarDate(currentYear, currentMonth, day);
    onChange({ target: { value: formatted } });
    setIsOpen(false);
    closeSubMenus();
  };

  const handleClear = () => {
    onChange({ target: { value: '' } });
    setIsOpen(false);
    closeSubMenus();
  };

  const handleYesterday = () => {
    setCurrentYear(defaultYear);
    setCurrentMonth(defaultMonth);
    onChange({ target: { value: defaultStr } });
    setIsOpen(false);
    closeSubMenus();
  };

  const handleSelectYear = (y) => {
    setCurrentYear(y);
    if (y === cutoffYear && currentMonth > cutoffMonth) {
      setCurrentMonth(cutoffMonth);
    }
    setIsYearOpen(false);
  };

  // Generate calendar matrix
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

  const effectiveMaxYear = Math.min(maxYear, cutoffYear);
  const yearOptions = buildYearOptions(effectiveMaxYear, minYear);

  const selectedParts = parseDateParts(value);
  const selectedDay = selectedParts?.day ?? null;
  const selectedMonth = selectedParts?.month ?? null;
  const selectedYear = selectedParts?.year ?? null;

  const toggleCalendarOpen = () => {
    if (!disabled) {
      setIsOpen((prev) => !prev);
    }
  };

  return (
    <div ref={containerRef} className={`premium-date-picker ${className}`} style={{ position: 'relative', width: '100%', ...style }}>
      <DatePickerTrigger
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        isOpen={isOpen}
        onToggle={toggleCalendarOpen}
        onClear={handleClear}
      />

      {isOpen && (
        <DatePickerPanel
          monthRef={monthRef}
          yearRef={yearRef}
          currentYear={currentYear}
          currentMonth={currentMonth}
          cutoffYear={cutoffYear}
          cutoffMonth={cutoffMonth}
          isMonthOpen={isMonthOpen}
          isYearOpen={isYearOpen}
          yearOptions={yearOptions}
          nextDisabled={nextMonthDisabled}
          firstDayIndex={firstDayIndex}
          daysInMonth={daysInMonth}
          prevMonthDays={prevMonthDays}
          selectedDay={selectedDay}
          selectedMonth={selectedMonth}
          selectedYear={selectedYear}
          footerActionLabel={minAge > 0 ? `${minAge} Yrs Ago` : 'Yesterday'}
          isDayDisabled={(dayNum) => isRestricted(currentYear, currentMonth, dayNum)}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onToggleMonth={() => {
            setIsYearOpen(false);
            setIsMonthOpen(prev => !prev);
          }}
          onSelectMonth={(idx) => {
            setCurrentMonth(idx);
            setIsMonthOpen(false);
          }}
          onToggleYear={() => {
            setIsMonthOpen(false);
            setIsYearOpen(prev => !prev);
          }}
          onSelectYear={handleSelectYear}
          onSelectDay={handleSelectDay}
          onClear={handleClear}
          onYesterday={handleYesterday}
        />
      )}

      <style>{`
        @keyframes calendarFadeIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default PremiumDatePicker;
