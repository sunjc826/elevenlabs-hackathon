// a*b + c*d in two register stages, with a valid bit beside the data.
// No backpressure: correct only if the consumer accepts every word.
module mac_free (
    input  wire        clk, rst,
    input  wire        in_valid,
    input  wire [15:0] a, b, c, d,
    output reg         out_valid,
    output reg  [32:0] y
);
    reg [31:0] p, q;
    reg        v1;

    always @(posedge clk) begin
        p <= a * b;
        q <= c * d;
        y <= p + q;
    end

    always @(posedge clk)
        if (rst) {out_valid, v1} <= 2'b00;
        else     {out_valid, v1} <= {v1, in_valid};
endmodule
