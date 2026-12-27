// Our own old hat, the narrator of the sorting quiz: a patched, bent, leathery thing whose folds make a face. Our own drawing,
// not the hat of the films. viewBox 0 0 400 350. The groups .hat-brow and .hat-mouth move when it speaks (QuizSort.astro).
export const HAT = `
<ellipse cx="200" cy="318" rx="186" ry="22" fill="#000" opacity=".28"/>
<path d="M12 292C40 262 92 262 128 268H274C318 260 364 264 388 288C396 300 372 312 340 318C262 334 138 334 62 320C28 314 4 304 12 292Z" fill="#4a3324"/>
<path d="M12 292C40 262 92 262 128 268H274C318 260 364 264 388 288C350 276 318 282 276 288C226 296 170 296 124 288C84 280 46 278 12 292Z" fill="#6b4b33"/>
<path d="M74 288C92 246 104 214 118 172C132 122 146 62 206 34C252 14 312 26 342 72C352 88 350 104 340 110C328 98 306 92 284 104C272 112 270 124 276 142C288 178 306 214 316 246C322 264 326 276 330 288C276 308 128 308 74 288Z" fill="#7d583b"/>
<path d="M206 34C252 14 312 26 342 72C352 88 350 104 340 110C328 98 306 92 284 104C272 112 270 124 276 142C288 178 306 214 316 246C322 264 326 276 330 288C304 298 268 302 232 303C262 262 252 214 240 176C228 136 226 96 254 76C236 66 214 56 206 34Z" fill="#5f412b"/>
<path d="M118 172C146 150 176 160 200 150C228 138 252 142 274 134M128 142C150 126 172 128 186 118M254 76C270 66 296 66 318 76M100 226C108 232 112 240 110 250M300 226C292 234 290 242 294 252" fill="none" stroke="#3d291b" stroke-width="5" stroke-linecap="round"/>
<g transform="rotate(-8 162 92)"><path d="M146 74h34l3 32h-38z" fill="#8d4a3a"/><path d="M146 74h34l3 32h-38z" fill="none" stroke="#e2c08a" stroke-width="2.6" stroke-dasharray="6 5"/></g>
<path d="M92 270c60 14 160 14 222 0l5 13c-66 18 -170 18 -234 0z" fill="#33211a"/><path d="M92 276c62 13 162 13 224 0" fill="none" stroke="#a9793f" stroke-width="2.4" stroke-dasharray="9 7"/>
<g class="hat-eyes"><path d="M132 196C146 182 172 182 184 200C170 210 146 210 132 196Z" fill="#1d110c"/><path d="M216 200C228 180 256 178 270 190C258 206 232 210 216 200Z" fill="#1d110c"/><circle cx="163" cy="197" r="5.5" fill="#ffd977"/><circle cx="238" cy="195" r="5.5" fill="#ffd977"/></g>
<g class="hat-brow"><path d="M120 186C136 164 170 164 194 190C172 178 142 178 120 186Z" fill="#94694a"/><path d="M208 190C224 160 262 156 284 176C258 170 230 174 208 190Z" fill="#94694a"/></g>
<path d="M200 196C194 210 188 218 192 224C198 230 208 228 212 222" fill="none" stroke="#3d291b" stroke-width="5" stroke-linecap="round"/>
<g class="hat-mouth"><path d="M126 236C160 250 238 250 282 232C268 262 232 270 200 269C166 268 140 258 126 236Z" fill="#1d110c"/><path d="M126 236C160 250 238 250 282 232" fill="none" stroke="#94694a" stroke-width="7" stroke-linecap="round"/><path d="M150 258C182 274 224 274 256 256" fill="none" stroke="#94694a" stroke-width="6" stroke-linecap="round"/></g>`;
