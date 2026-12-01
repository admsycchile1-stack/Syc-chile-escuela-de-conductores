const palettes = [
  { strong: '#102c2c', stripe: '#367357', soft: '#e1eee3', today: '#e9ed9b' },
  { strong: '#193758', stripe: '#396d9c', soft: '#e7eff9', today: '#c7e2f7' },
  { strong: '#483060', stripe: '#795397', soft: '#f0e8f6', today: '#e1cef1' },
  { strong: '#643623', stripe: '#9f593a', soft: '#f9ebe1', today: '#f5d5b8' },
  { strong: '#424922', stripe: '#687c38', soft: '#eef1dc', today: '#e3ecaa' },
  { strong: '#70354e', stripe: '#a55778', soft: '#f8e8f0', today: '#f4cce1' },
  { strong: '#254763', stripe: '#3c6891', soft: '#e5f1f8', today: '#bfe7f0' },
  { strong: '#5e471c', stripe: '#8b6b2c', soft: '#f6edd7', today: '#f4e0a1' },
  { strong: '#324369', stripe: '#586c9b', soft: '#e9edf9', today: '#cfd8fc' },
  { strong: '#603635', stripe: '#9a5650', soft: '#faeae8', today: '#f8d1cb' },
  { strong: '#344e43', stripe: '#527d6c', soft: '#e6f1e9', today: '#c8e9d2' },
  { strong: '#513e62', stripe: '#826794', soft: '#eee9f5', today: '#dccff0' },
];

export const instructorPalette = (id) => {
  const index = Math.max(1, Number(id) || 1) - 1;
  if (palettes[index]) return palettes[index];
  const hue = (index * 137.507764) % 360;
  return {
    strong: `hsl(${hue}, 44%, 27%)`, stripe: `hsl(${hue}, 40%, 43%)`,
    soft: `hsl(${hue}, 45%, 93%)`, today: `hsl(${hue}, 55%, 84%)`,
  };
};
