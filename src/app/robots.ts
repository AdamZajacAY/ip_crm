import type { MetadataRoute } from "next";

/** CRM nie jest stroną publiczną — wyszukiwarki nie indeksują niczego. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
