// The same pipeline with backpressure: one enable freezes both stages.
// en runs from the out_ready port to every flop here and on to in_ready.
module mac_stall (
    input  wire        clk, rst,
    input  wire        in_valid,
    output wire        in_ready,
    input  wire [15:0] a, b, c, d,
    output reg         out_valid,
    input  wire        out_ready,
    output reg  [32:0] y
);
    reg [31:0] p, q;
    reg        v1;

    wire en = out_ready | ~out_valid;
    assign in_ready = en;

    always @(posedge clk) if (en) begin
        p <= a * b;
        q <= c * d;
        y <= p + q;
    end

    always @(posedge clk)
        if (rst)     {out_valid, v1} <= 2'b00;
        else if (en) {out_valid, v1} <= {v1, in_valid};
endmodule
