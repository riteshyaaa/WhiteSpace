export function Sketches() {
  return (
    <div aria-hidden="true" className="sketches">
      <svg viewBox="0 0 260 360" className="left-sketch">
        <g fill="none" stroke="#202126" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-20 298C77 225 103 366 157 303C198 255 117 243 144 294Q167 332 221 247" strokeDasharray="8 9"/>
          <g className="pencil-art">
            <g transform="rotate(35 142 178)">
              <path fill="#ffe16b" d="M121 97H164V228L142 267L121 228Z"/>
              <path fill="#ffb543" d="M151 98H164V228L151 224Z"/>
              <path fill="#fff4d7" d="M121 228L133 222L143 228L152 223L164 228L142 267Z"/>
              <path fill="#202126" d="M134 252H150L142 267Z"/>
              <path d="M134 221V113M152 223V116"/>
              <path fill="#ff978a" d="M121 103V85Q121 74 133 74H153Q164 74 164 85V103Z"/>
              <rect x="119" y="98" width="47" height="16" rx="3" fill="#fff"/>
            </g>
          </g>
          <path d="M58 110L44 93M71 100L69 80M46 125L24 121"/>
          <path fill="#a69aff" d="M205 172Q208 197 231 199Q208 200 205 225Q202 201 180 199Q202 195 205 172Z"/>
        </g>
      </svg>
      <svg viewBox="0 0 260 360" className="right-sketch">
        <g fill="none" stroke="#202126" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M300 336C205 364 111 332 142 279C168 235 214 308 145 308C98 308 50 262 86 196" strokeDasharray="7 10"/>
          <g className="plane-art">
            <path fill="#fff" d="M29 118L213 51L149 201L101 154L76 181L72 139Z"/>
            <path fill="#92bbff" d="M72 139L213 51L91 145L76 181Z"/>
            <path d="M91 145L101 154M167 128L178 101"/>
          </g>
          <path fill="#ffe16b" d="M33 201L41 219L60 213L48 231L65 243L44 241L41 260L32 242L13 249L24 232L8 220L29 222Z"/>
        </g>
      </svg>
    </div>
  );
}

export function FeatureArt({ kind }: { kind: "route" | "edit" | "share" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 178" className="feature-art" fill="none" stroke="#1c2027" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {kind === "route" && <>
        <path d="M74 55H171Q194 55 194 78V100Q194 123 217 123H244M235 115L245 123L235 131"/>
        <rect x="30" y="32" width="89" height="48" rx="11" fill="white"/>
        <path fill="#ffd45c" d="M135 55L161 29L187 55L161 81Z"/>
        <path fill="#fff" d="M251 102a23 9 0 0 1 46 0v39a23 9 0 0 1-46 0Z"/>
        <path d="M251 102a23 9 0 0 0 46 0M251 120a23 9 0 0 0 46 0M52 51H98M52 61H77"/>
        <circle className="packet" r="6" cx="194" cy="89" fill="#3862fc"/>
      </>}
      {kind === "edit" && <g className="resize-art">
        <rect x="82" y="36" width="156" height="106" stroke="#375be9" strokeDasharray="5 5"/>
        <ellipse cx="160" cy="89" rx="70" ry="44" fill="#ff987d" transform="rotate(-9 160 89)"/>
        <path d="M145 76v6M173 73v6M144 98Q163 116 181 92"/>
        {[82,238].map(x => [36,142].map(y => <rect key={x+y} x={x-5} y={y-5} width="10" height="10" fill="white" stroke="#375be9"/>))}
        <path d="M244 147L267 154L257 158L253 169Z" fill="#1c2027"/>
      </g>}
      {kind === "share" && <>
        <path d="M62 110C110 22 220 28 236 73S157 153 129 109S243 45 267 103" stroke="#8160cc" strokeWidth="4"/>
        {["Maya","You"].map((name,i) => <g key={name} className="collab-art" transform={i ? "translate(187 87)" : "translate(48 37)"}>
          <g><path d="M0 0L10 28L15 15L28 10Z" fill={i ? "#ff987d" : "#4266ff"}/>
          <rect x="17" y="21" width="65" height="30" rx="9" fill={i ? "#ff987d" : "#4266ff"}/>
          <text x="49" y="41" fontSize="14" textAnchor="middle" stroke="none" fontWeight="600" fill={i ? "#151515" : "white"}>{name}</text></g>
        </g>)}
      </>}
    </svg>
  );
}
