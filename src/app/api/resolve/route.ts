import { NextRequest, NextResponse } from "next/server";
import { detectNameType, resolveName } from "@/lib/nft/resolve-name";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("name" in body) ||
    typeof (body as Record<string, unknown>).name !== "string"
  ) {
    return NextResponse.json(
      { error: "Missing or invalid field: name (string)" },
      { status: 400 }
    );
  }

  const name = ((body as Record<string, unknown>).name as string).trim();

  if (!name) {
    return NextResponse.json(
      { error: "name must not be empty" },
      { status: 400 }
    );
  }

  const nameType = detectNameType(name);

  if (!nameType) {
    return NextResponse.json(
      { error: "Unrecognised name type. Supported: .eth, .sol, .ton" },
      { status: 422 }
    );
  }

  const resolved = await resolveName(name);

  if (!resolved) {
    return NextResponse.json(
      { error: "Name could not be resolved" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    name,
    nameType,
    address: resolved.address,
    chain: resolved.chain,
  });
}
