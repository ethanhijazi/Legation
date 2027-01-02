export function Landscape() {
  return (
    <svg className="land" viewBox="0 0 420 250" aria-hidden="true" fill="none">
      <circle cx="277" cy="84" r="61" fill="#ce8e3a" />
      <path d="M0 250Q78 65 190 143T420 96V250H0Z" fill="#c3c9d2" />
      <path d="M0 250Q120 200 227 149T420 129V250H0Z" fill="#6d7f9c" />
      <path d="M0 250Q100 121 240 186T420 155V250H0Z" fill="#1b355a" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={`M0 ${254 + i * 9}Q100 ${125 + i * 9} 240 ${190 + i * 9}T420 ${159 + i * 9}`}
          stroke="#8494ad"
          strokeWidth="1.3"
        />
      ))}
    </svg>
  );
}
